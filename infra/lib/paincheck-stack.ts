import { resolve } from 'node:path';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import type { Construct } from 'constructs';

/** The reminder Lambda sleeps until the reminder is due, so the delay must fit inside its timeout. */
export const MAX_REMINDER_DELAY_SECONDS = 45;
const FUNCTION_NAME = 'paincheck-api';
const repoRoot = resolve(import.meta.dirname, '../..');
const serverDir = resolve(repoRoot, 'apps/server');
/** Each site's subdomain when the stack is given a custom domain (e.g. patient.afteryou.click). */
export const SUBDOMAINS = { patient: 'patient', staff: 'staff', admin: 'admin' } as const;

const appDirs = {
  patient: resolve(repoRoot, 'apps/patient'),
  staff: resolve(repoRoot, 'apps/staff'),
  admin: resolve(repoRoot, 'apps/admin'),
};

export interface PaincheckStackProps extends StackProps {
  /** Delay between a dose and its reminder push. */
  reminderDelaySeconds: number;
  /** Secret header value CloudFront sends to the Lambda. */
  originSecret: string;
  /** Contact for push services (mailto: or https: URL). Apple rejects localhost. */
  vapidSubject: string;
  /** Built frontend to deploy for every site instead of each app's `dist` (tests). */
  frontendDir?: string;
  /**
   * Serve the sites at <subdomain>.<zoneName> (see SUBDOMAINS) as well as their cloudfront.net addresses. The
   * certificate must cover those names and be in us-east-1 (see CertStack); the alias records go in the hosted zone.
   */
  domain?: { zoneName: string; hostedZoneId: string; certificate: acm.ICertificate };
}

export class PaincheckStack extends Stack {
  constructor(scope: Construct, id: string, props: PaincheckStackProps) {
    super(scope, id, props);

    if (props.reminderDelaySeconds > MAX_REMINDER_DELAY_SECONDS) {
      throw new Error(
        `reminderDelaySeconds=${props.reminderDelaySeconds} exceeds ${MAX_REMINDER_DELAY_SECONDS}s: the Lambda sleeps until the reminder is due. ` +
          'Use a scheduler (e.g. EventBridge Scheduler) for longer delays.',
      );
    }

    // --- Data -------------------------------------------------------------------------------
    const table = new dynamodb.Table(this, 'Table', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expiresAt',
      removalPolicy: RemovalPolicy.DESTROY, // POC: `cdk destroy` removes the data too
    });

    // --- Secrets ----------------------------------------------------------------------------
    // The shared keys for the staff and management apps. Generated here; read them with
    // `aws secretsmanager get-secret-value --secret-id <ARN from the outputs>`.
    const keySecret = (id: string, description: string) => new secretsmanager.Secret(this, id, {
      description,
      generateSecretString: { passwordLength: 32, excludePunctuation: true },
      removalPolicy: RemovalPolicy.DESTROY, // POC: `cdk destroy` removes the keys too
    });
    const staffKey = keySecret('StaffKey', 'Pain check: shared key for the staff app');
    const adminKey = keySecret('AdminKey', 'Pain check: shared key for the management app');

    // --- API --------------------------------------------------------------------------------
    const api = new NodejsFunction(this, 'Api', {
      functionName: FUNCTION_NAME, // fixed so the function can be granted permission to invoke itself
      entry: resolve(serverDir, 'src/lambda.ts'),
      // npm workspaces: one lockfile at the repo root.
      projectRoot: repoRoot,
      depsLockFilePath: resolve(repoRoot, 'package-lock.json'),
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(MAX_REMINDER_DELAY_SECONDS + 15),
      environment: {
        TABLE_NAME: table.tableName,
        REMINDER_DELAY_MS: String(props.reminderDelaySeconds * 1000),
        ORIGIN_SECRET: props.originSecret,
        VAPID_SUBJECT: props.vapidSubject,
        STAFF_KEY_SECRET_ARN: staffKey.secretArn,
        ADMIN_KEY_SECRET_ARN: adminKey.secretArn,
      },
      bundling: { minify: true, sourceMap: true, target: 'node22' },
    });
    table.grantReadWriteData(api);
    staffKey.grantRead(api);
    adminKey.grantRead(api);
    api.addToRolePolicy(new iam.PolicyStatement({
      actions: ['lambda:InvokeFunction'],
      resources: [`arn:${this.partition}:lambda:${this.region}:${this.account}:function:${FUNCTION_NAME}`],
    }));
    const apiUrl = api.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.NONE });

    // --- Frontends ---------------------------------------------------------------------------
    // Three sites (patient, staff, management), each its own S3 bucket + CloudFront distribution, so they never share
    // storage or a service worker. Each forwards /api/* to the same Lambda with the origin secret.

    // Client-side routes (/history, ...) have no file in S3: serve index.html for extension-less paths.
    const spaRewrite = new cloudfront.Function(this, 'SpaRewrite', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`function handler(event) {
  var request = event.request;
  var last = request.uri.split('/').pop();
  if (last.indexOf('.') === -1) request.uri = '/index.html';
  return request;
}`),
    });

    const domain = props.domain;
    const zone = domain && route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', { hostedZoneId: domain.hostedZoneId, zoneName: domain.zoneName });

    /** One site. `prefix` is '' for the patient site, so its resources keep the ids (and URL) they were first deployed with. */
    const site = (prefix: string, subdomain: string, dir: string, extra: s3deploy.ISource[] = []) => {
      const host = domain ? `${subdomain}.${domain.zoneName}` : undefined;
      const bucket = new s3.Bucket(this, `${prefix}Site`, {
        blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
        encryption: s3.BucketEncryption.S3_MANAGED,
        enforceSSL: true,
        removalPolicy: RemovalPolicy.DESTROY,
        autoDeleteObjects: true,
      });
      const siteOrigin = origins.S3BucketOrigin.withOriginAccessControl(bucket);
      const distribution = new cloudfront.Distribution(this, `${prefix}Cdn`, {
        priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
        ...(host && domain ? { domainNames: [host], certificate: domain.certificate } : {}),
        defaultRootObject: 'index.html',
        defaultBehavior: {
          origin: siteOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          // index.html, sw.js, the manifest and config.json must always be fresh; hashed assets are cached below.
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
          functionAssociations: [{ function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
        },
        additionalBehaviors: {
          '/assets/*': {
            origin: siteOrigin,
            viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
            cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
            responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
          },
          '/api/*': {
            origin: new origins.FunctionUrlOrigin(apiUrl, { customHeaders: { 'x-origin-verify': props.originSecret } }),
            viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
            allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
            cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
            originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
          },
        },
      });
      new s3deploy.BucketDeployment(this, `${prefix}DeploySite`, {
        sources: [s3deploy.Source.asset(props.frontendDir ?? resolve(dir, 'dist')), ...extra],
        destinationBucket: bucket,
        distribution,
        distributionPaths: ['/*'],
      });
      if (!host || !zone) return `https://${distribution.distributionDomainName}`;
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
      new route53.ARecord(this, `${prefix || 'Patient'}AliasA`, { zone, recordName: subdomain, target });
      new route53.AaaaRecord(this, `${prefix || 'Patient'}AliasAAAA`, { zone, recordName: subdomain, target });
      return `https://${host}`;
    };

    const patientUrl = site('', SUBDOMAINS.patient, appDirs.patient);
    // The staff app reads the patient site's address at runtime, for invite links and QR codes. (It can't be baked into
    // the build: the address only exists once the distribution does.)
    const staffUrl = site('Staff', SUBDOMAINS.staff, appDirs.staff, [s3deploy.Source.jsonData('config.json', { patientAppUrl: patientUrl })]);
    const adminUrl = site('Admin', SUBDOMAINS.admin, appDirs.admin);

    new CfnOutput(this, 'SiteUrl', { value: patientUrl, description: 'Patient app' });
    new CfnOutput(this, 'StaffSiteUrl', { value: staffUrl, description: 'Staff app' });
    new CfnOutput(this, 'AdminSiteUrl', { value: adminUrl, description: 'Management app' });
    new CfnOutput(this, 'StaffKeySecretArn', { value: staffKey.secretArn, description: 'Staff key (read it with aws secretsmanager get-secret-value)' });
    new CfnOutput(this, 'AdminKeySecretArn', { value: adminKey.secretArn, description: 'Admin key (read it with aws secretsmanager get-secret-value)' });
    new CfnOutput(this, 'ApiFunctionUrl', { value: apiUrl.url, description: 'Direct URL (rejected without the origin secret)' });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
