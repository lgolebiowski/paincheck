import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { CertStack } from '../lib/cert-stack';
import { PaincheckStack, SUBDOMAINS } from '../lib/paincheck-stack';

const frontendDir = mkdtempSync(join(tmpdir(), 'pc-fe-'));
writeFileSync(join(frontendDir, 'index.html'), '<html></html>');
const account = '111111111111';

function make() {
  const app = new App();
  const cert = new CertStack(app, 'Cert', { env: { account, region: 'us-east-1' }, zoneName: 'example.org', hostedZoneId: 'ZTEST', subdomains: Object.values(SUBDOMAINS) });
  const main = new PaincheckStack(app, 'Main', {
    env: { account, region: 'eu-central-1' }, crossRegionReferences: true,
    reminderDelaySeconds: 20, originSecret: 'secret', vapidSubject: 'mailto:test@example.com', frontendDir,
    domain: { zoneName: 'example.org', hostedZoneId: 'ZTEST', certificate: cert.certificate },
  });
  return { app, cert: Template.fromStack(cert), main: Template.fromStack(main) };
}

describe('custom domains', () => {
  const { app, cert, main } = make();

  it('one DNS-validated certificate in us-east-1 covers the three subdomains', () => {
    cert.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'patient.example.org',
      SubjectAlternativeNames: ['staff.example.org', 'admin.example.org'],
      ValidationMethod: 'DNS',
    });
  });

  it('each site answers on its subdomain with that certificate', () => {
    const aliases = Object.values(main.findResources('AWS::CloudFront::Distribution')).map((d) => {
      const cfg = d.Properties.DistributionConfig;
      expect(cfg.ViewerCertificate.SslSupportMethod).toBe('sni-only');
      return cfg.Aliases;
    });
    expect(aliases.flat().sort()).toEqual(['admin.example.org', 'patient.example.org', 'staff.example.org']);
  });

  it('adds A and AAAA alias records for exactly those names (the apex and www are left alone)', () => {
    const records = Object.values(main.findResources('AWS::Route53::RecordSet')).map((r) => `${r.Properties.Name} ${r.Properties.Type}`);
    expect(records.sort()).toEqual([
      'admin.example.org. A', 'admin.example.org. AAAA',
      'patient.example.org. A', 'patient.example.org. AAAA',
      'staff.example.org. A', 'staff.example.org. AAAA',
    ]);
  });

  it('points the staff app’s QR codes at the patient subdomain', () => {
    // The address is known up front, so it is written straight into config.json (one of the synthesized assets).
    const out = app.synth().directory;
    const configs = readdirSync(out).map((d) => join(out, d, 'config.json')).filter((f) => existsSync(f));
    expect(configs.map((f) => JSON.parse(readFileSync(f, 'utf8')))).toEqual([{ patientAppUrl: 'https://patient.example.org' }]);
  });
});
