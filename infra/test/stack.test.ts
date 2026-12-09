import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { PaincheckStack } from '../lib/paincheck-stack';

const frontendDir = mkdtempSync(join(tmpdir(), 'pc-fe-'));
writeFileSync(join(frontendDir, 'index.html'), '<html></html>');

const make = (delay = 20) =>
  new PaincheckStack(new App(), 'T', {
    env: { account: '111111111111', region: 'eu-central-1' },
    reminderDelaySeconds: delay, originSecret: 'secret', vapidSubject: 'mailto:test@example.com', frontendDir,
  });

describe('PaincheckStack', () => {
  const t = Template.fromStack(make());

  it('uses an on-demand DynamoDB table with TTL', () => {
    t.hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
      TimeToLiveSpecification: { AttributeName: 'expiresAt', Enabled: true },
    });
  });

  it('configures the Lambda with the reminder delay and may invoke only itself', () => {
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'paincheck-api',
      Environment: { Variables: Match.objectLike({ REMINDER_DELAY_MS: '20000', ORIGIN_SECRET: 'secret' }) },
    });
    const policies = Object.values(t.findResources('AWS::IAM::Policy'));
    const invoke = policies.flatMap((p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[])
      .filter((st) => [st.Action].flat().includes('lambda:InvokeFunction'));
    expect(invoke).toHaveLength(1);
    const arn = JSON.stringify(invoke[0]!.Resource);
    expect(arn).toContain(':lambda:eu-central-1:111111111111:function:paincheck-api');
  });

  it('exposes a public Function URL (CloudFront authenticates with the origin header)', () => {
    t.hasResourceProperties('AWS::Lambda::Url', { AuthType: 'NONE' });
  });

  it('keeps the bucket private', () => {
    t.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
    });
  });

  it('routes /api/* to the Lambda with the secret header and every HTTP method', () => {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([Match.objectLike({
          PathPattern: '/api/*',
          AllowedMethods: ['GET', 'HEAD', 'OPTIONS', 'PUT', 'PATCH', 'POST', 'DELETE'],
        })]),
        Origins: Match.arrayWith([Match.objectLike({
          OriginCustomHeaders: [{ HeaderName: 'x-origin-verify', HeaderValue: 'secret' }],
        })]),
      }),
    });
  });

  it('serves three sites (patient, staff, management), each forwarding /api/* to the Lambda with the origin secret', () => {
    const cdns = Object.values(t.findResources('AWS::CloudFront::Distribution'));
    expect(cdns).toHaveLength(3);
    for (const d of cdns) {
      const cfg = d.Properties.DistributionConfig;
      expect(cfg.CacheBehaviors.map((b: { PathPattern: string }) => b.PathPattern)).toContain('/api/*');
      expect(JSON.stringify(cfg.Origins)).toContain('x-origin-verify');
    }
    expect(Object.keys(t.findResources('AWS::S3::Bucket')).filter((k) => /^(Staff|Admin)?Site[A-F0-9]{8}$/.test(k))).toHaveLength(3);
  });

  it('keeps the patient site’s original resource ids, so its live URL is not replaced', () => {
    const ids = Object.keys(t.findResources('AWS::CloudFront::Distribution'));
    expect(ids.some((k) => /^Cdn[A-F0-9]{8}$/.test(k))).toBe(true);
    expect(ids.some((k) => /^StaffCdn/.test(k)) && ids.some((k) => /^AdminCdn/.test(k))).toBe(true);
  });

  it('generates the staff and admin keys in Secrets Manager and lets only the Lambda read them', () => {
    const secrets = t.findResources('AWS::SecretsManager::Secret');
    expect(Object.keys(secrets)).toHaveLength(2);
    t.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'paincheck-api',
      Environment: { Variables: Match.objectLike({ STAFF_KEY_SECRET_ARN: Match.anyValue(), ADMIN_KEY_SECRET_ARN: Match.anyValue() }) },
    });
    const statements = Object.values(t.findResources('AWS::IAM::Policy'))
      .flatMap((p) => p.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[])
      .filter((st) => [st.Action].flat().includes('secretsmanager:GetSecretValue'));
    const readable = JSON.stringify(statements.map((st) => st.Resource));
    for (const id of Object.keys(secrets)) expect(readable).toContain(id);
  });

  it('gives the staff site a config.json with the patient site address (for QR codes)', () => {
    const deployments = Object.entries(t.findResources('Custom::CDKBucketDeployment'));
    expect(deployments).toHaveLength(3);
    const staff = deployments.find(([id]) => id.startsWith('StaffDeploySite'))!;
    expect(staff[1].Properties.SourceMarkers).toBeDefined();
    expect(JSON.stringify(staff[1].Properties.SourceMarkers)).toContain('Cdn');
  });

  it('rejects a delay the Lambda cannot sleep through', () => {
    expect(() => make(600)).toThrow(/exceeds 45s/);
  });
});
