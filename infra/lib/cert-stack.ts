import { Stack, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as route53 from 'aws-cdk-lib/aws-route53';
import type { Construct } from 'constructs';

export interface CertStackProps extends StackProps {
  /** The Route 53 hosted zone the sites live under, e.g. afteryou.click. */
  zoneName: string;
  hostedZoneId: string;
  /** Subdomains the certificate covers, e.g. ['patient', 'staff', 'admin']. */
  subdomains: string[];
}

/**
 * The TLS certificate for the sites' custom domains. CloudFront only accepts certificates from us-east-1, so this
 * stack lives there and hands the certificate to PaincheckStack through a cross-region reference.
 * ACM validates it with DNS records it adds to the hosted zone.
 */
export class CertStack extends Stack {
  readonly certificate: acm.ICertificate;

  constructor(scope: Construct, id: string, props: CertStackProps) {
    super(scope, id, { ...props, crossRegionReferences: true });
    const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', { hostedZoneId: props.hostedZoneId, zoneName: props.zoneName });
    const [first, ...rest] = props.subdomains.map((s) => `${s}.${props.zoneName}`);
    if (!first) throw new Error('CertStack needs at least one subdomain');
    this.certificate = new acm.Certificate(this, 'Certificate', {
      domainName: first,
      subjectAlternativeNames: rest,
      validation: acm.CertificateValidation.fromDns(zone),
    });
  }
}
