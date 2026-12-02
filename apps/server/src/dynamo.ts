import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand, DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand, type DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import type { Repo } from './repo';
import type { Dose, Patient, PatientData, PendingReminder, Reading, StoredSubscription } from './types';

const toPatient = (i: Record<string, unknown>): Patient => ({
  id: i.id as string, label: i.label as string, createdAt: i.createdAt as number,
  ...(typeof i.linkedAt === 'number' ? { linkedAt: i.linkedAt } : {}),
});

/**
 * Single-table layout (partition key `pk`, sort key `sk`). Every patient has its own partition, so a query can
 * only ever return one patient's items:
 *   P#<patientId> / SUB#<endpoint>            push subscription
 *   P#<patientId> / REM#<id>                  pending reminder (TTL attribute `expiresAt` cleans up leftovers)
 *   P#<patientId> / READ#<at, zero-padded>#<id>  pain reading (sorted by time, idempotent per id)
 *   P#<patientId> / DOSE#<at, zero-padded>#<id>  medication dose
 *   PATIENTS / P#<patientId>                  the staff list of patients (one query lists them all; staff routes only)
 *   INVITE#<code> / INVITE                    unused invite code (`expiresAtMs` is checked; TTL `expiresAt` cleans up)
 *   CONFIG / vapid                            VAPID key pair (shared by the whole deployment)
 */
const CONFIG = 'CONFIG';
const PATIENTS = 'PATIENTS';
const TTL_GRACE_S = 60 * 60;

export interface VapidKeys { publicKey: string; privateKey: string }

const pkOf = (patientId: string) => `P#${patientId}`;
const timeKey = (prefix: 'READ' | 'DOSE', at: number, id: string) => `${prefix}#${String(Math.max(0, Math.trunc(at))).padStart(15, '0')}#${id}`;

export function createDynamoRepo(db: DynamoDBDocumentClient, table: string): Repo & {
  getVapid(): Promise<VapidKeys | null>;
  putVapidIfAbsent(keys: VapidKeys): Promise<boolean>;
} {
  async function queryPrefix(pk: string, skPrefix: string): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let key: Record<string, unknown> | undefined;
    do {
      const res = await db.send(new QueryCommand({
        TableName: table, KeyConditionExpression: 'pk = :pk AND begins_with(sk, :p)',
        ExpressionAttributeValues: { ':pk': pk, ':p': skPrefix }, ConsistentRead: true, ExclusiveStartKey: key,
      }));
      items.push(...(res.Items ?? []));
      key = res.LastEvaluatedKey;
    } while (key);
    return items;
  }

  async function batchDelete(pk: string, sks: string[]): Promise<void> {
    for (let i = 0; i < sks.length; i += 25) {
      await db.send(new BatchWriteCommand({
        RequestItems: { [table]: sks.slice(i, i + 25).map((sk) => ({ DeleteRequest: { Key: { pk, sk } } })) },
      }));
    }
  }

  async function batchPut(items: Record<string, unknown>[]): Promise<void> {
    for (let i = 0; i < items.length; i += 25) {
      await db.send(new BatchWriteCommand({
        RequestItems: { [table]: items.slice(i, i + 25).map((Item) => ({ PutRequest: { Item } })) },
      }));
    }
  }

  const readingItem = (p: string, r: Reading) => ({ pk: pkOf(p), sk: timeKey('READ', r.at, r.id), id: r.id, at: r.at, level: r.level });
  const doseItem = (p: string, d: Dose) => ({ pk: pkOf(p), sk: timeKey('DOSE', d.at, d.id), id: d.id, at: d.at, drug: d.drug, by: d.by });

  const toReminder = (i: Record<string, unknown>): PendingReminder => ({
    id: (i.sk as string).slice('REM#'.length), dueAt: i.dueAt as number, kind: i.kind as PendingReminder['kind'],
    ...(i.drug ? { drug: i.drug as PendingReminder['drug'] } : {}),
  });

  return {
    async putPatient(p) {
      // Ids are random UUIDs; the condition guarantees an existing patient is never overwritten.
      await db.send(new PutCommand({
        TableName: table, Item: { pk: PATIENTS, sk: `P#${p.id}`, id: p.id, label: p.label, createdAt: p.createdAt },
        ConditionExpression: 'attribute_not_exists(pk)',
      }));
    },
    async listPatients() {
      return (await queryPrefix(PATIENTS, 'P#')).map(toPatient);
    },
    async getPatient(id) {
      const res = await db.send(new GetCommand({ TableName: table, Key: { pk: PATIENTS, sk: `P#${id}` }, ConsistentRead: true }));
      return res.Item ? toPatient(res.Item) : null;
    },
    async markLinked(id, at) {
      try {
        await db.send(new UpdateCommand({
          TableName: table, Key: { pk: PATIENTS, sk: `P#${id}` },
          UpdateExpression: 'SET linkedAt = :at', ConditionExpression: 'attribute_exists(pk)', ExpressionAttributeValues: { ':at': at },
        }));
      } catch (e) {
        if (!(e instanceof ConditionalCheckFailedException)) throw e;
      }
    },
    async putInvite(invite) {
      await db.send(new PutCommand({
        TableName: table,
        Item: {
          pk: `INVITE#${invite.code}`, sk: 'INVITE', patientId: invite.patientId,
          expiresAtMs: invite.expiresAt, expiresAt: Math.floor(invite.expiresAt / 1000) + TTL_GRACE_S,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      }));
    },
    async claimInvite(code, now) {
      // Delete-if-unexpired in one step: of two phones using the same code, only one gets the patient id.
      // TTL deletion can lag by days, so expiry is checked here rather than left to TTL.
      try {
        const res = await db.send(new DeleteCommand({
          TableName: table, Key: { pk: `INVITE#${code}`, sk: 'INVITE' },
          ConditionExpression: 'attribute_exists(pk) AND expiresAtMs > :now', ExpressionAttributeValues: { ':now': now },
          ReturnValues: 'ALL_OLD',
        }));
        return (res.Attributes?.patientId as string | undefined) ?? null;
      } catch (e) {
        if (e instanceof ConditionalCheckFailedException) return null;
        throw e;
      }
    },
    async listSubscriptions(p) {
      return (await queryPrefix(pkOf(p), 'SUB#')).map((i) => ({
        endpoint: (i.sk as string).slice('SUB#'.length), keys: i.keys as StoredSubscription['keys'], lang: i.lang as StoredSubscription['lang'],
      }));
    },
    async putSubscription(p, s) {
      await db.send(new PutCommand({ TableName: table, Item: { pk: pkOf(p), sk: `SUB#${s.endpoint}`, keys: s.keys, lang: s.lang } }));
    },
    async deleteSubscription(p, endpoint) {
      await db.send(new DeleteCommand({ TableName: table, Key: { pk: pkOf(p), sk: `SUB#${endpoint}` } }));
    },
    async putReminder(p, r) {
      await db.send(new PutCommand({
        TableName: table,
        Item: { pk: pkOf(p), sk: `REM#${r.id}`, dueAt: r.dueAt, kind: r.kind, drug: r.drug, expiresAt: Math.floor(r.dueAt / 1000) + TTL_GRACE_S },
      }));
    },
    async getReminder(p, id) {
      const res = await db.send(new GetCommand({ TableName: table, Key: { pk: pkOf(p), sk: `REM#${id}` }, ConsistentRead: true }));
      return res.Item ? toReminder(res.Item) : null;
    },
    async deleteReminder(p, id) {
      try {
        await db.send(new DeleteCommand({ TableName: table, Key: { pk: pkOf(p), sk: `REM#${id}` }, ConditionExpression: 'attribute_exists(pk)' }));
        return true;
      } catch (e) {
        if (e instanceof ConditionalCheckFailedException) return false;
        throw e;
      }
    },
    async deleteAllReminders(p) {
      const items = await queryPrefix(pkOf(p), 'REM#');
      await batchDelete(pkOf(p), items.map((i) => i.sk as string));
      return items.length;
    },
    async putReading(p, r) {
      await db.send(new PutCommand({ TableName: table, Item: readingItem(p, r) }));
    },
    async putDose(p, d) {
      await db.send(new PutCommand({ TableName: table, Item: doseItem(p, d) }));
    },
    async getData(p) {
      const [readings, doses] = await Promise.all([queryPrefix(pkOf(p), 'READ#'), queryPrefix(pkOf(p), 'DOSE#')]);
      return {
        readings: readings.map((i) => ({ id: i.id as string, at: i.at as number, level: i.level as number })),
        doses: doses.map((i) => ({ id: i.id as string, at: i.at as number, drug: i.drug as Dose['drug'], by: i.by as string })),
      } satisfies PatientData;
    },
    async replaceData(p, data) {
      const old = [...(await queryPrefix(pkOf(p), 'READ#')), ...(await queryPrefix(pkOf(p), 'DOSE#'))];
      await batchDelete(pkOf(p), old.map((i) => i.sk as string));
      await batchPut([...data.readings.map((r) => readingItem(p, r)), ...data.doses.map((d) => doseItem(p, d))]);
    },
    async getVapid() {
      const res = await db.send(new GetCommand({ TableName: table, Key: { pk: CONFIG, sk: 'vapid' }, ConsistentRead: true }));
      return res.Item ? { publicKey: res.Item.publicKey as string, privateKey: res.Item.privateKey as string } : null;
    },
    async putVapidIfAbsent(keys) {
      try {
        await db.send(new PutCommand({ TableName: table, Item: { pk: CONFIG, sk: 'vapid', ...keys }, ConditionExpression: 'attribute_not_exists(pk)' }));
        return true;
      } catch (e) {
        if (e instanceof ConditionalCheckFailedException) return false;
        throw e;
      }
    },
  };
}
