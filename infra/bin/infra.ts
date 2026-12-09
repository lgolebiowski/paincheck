import { App } from 'aws-cdk-lib';
import { CertStack } from '../lib/cert-stack';
import { loadOriginSecret } from '../lib/origin-secret';
import { PaincheckStack, SUBDOMAINS } from '../lib/paincheck-stack';

const app = new App();
const num = (v: unknown, d: number) => (v === undefined ? d : Number(v));
const account = process.env.CDK_DEFAULT_ACCOUNT;

// Custom domains (patient./staff./admin.<domainName>) when cdk.json (or -c) names a Route 53 hosted zone in this account.
const domainName = app.node.tryGetContext('domainName') as string | undefined;
const hostedZoneId = app.node.tryGetContext('hostedZoneId') as string | undefined;
const cert = domainName && hostedZoneId
  ? new CertStack(app, 'PaincheckCertStack', { env: { account, region: 'us-east-1' }, zoneName: domainName, hostedZoneId, subdomains: Object.values(SUBDOMAINS) })
  : undefined;

new PaincheckStack(app, 'PaincheckStack', {
  env: { account, region: 'eu-central-1' },
  crossRegionReferences: true,
  // Override with: cdk deploy -c reminderDelaySeconds=30 -c vapidSubject=mailto:you@example.com
  reminderDelaySeconds: num(app.node.tryGetContext('reminderDelaySeconds'), 20),
  vapidSubject: String(app.node.tryGetContext('vapidSubject') ?? 'https://localhost'),
  originSecret: loadOriginSecret(),
  ...(cert && domainName && hostedZoneId ? { domain: { zoneName: domainName, hostedZoneId, certificate: cert.certificate } } : {}),
});
