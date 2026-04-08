import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Terms of Service",
};

const LAST_UPDATED = "April 6, 2026";

export default function TermsOfServicePage() {
  return (
    <div className="h-screen overflow-y-auto bg-background">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Link>

        <h1 className="text-3xl font-bold tracking-tight mb-2">Terms of Service</h1>
        <p className="text-muted-foreground mb-10">Last updated: {LAST_UPDATED}</p>

        <div className="prose prose-invert prose-sm max-w-none space-y-8 text-foreground/80">
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">1. Agreement and Instance Operator</h2>
            <p>
              These Terms of Service ("Terms") govern your access to and use of
              this deployment of Teichat Community Edition ("Teichat CE"),
              including any website, application, chat interface, file-upload
              workflow, and related functionality made available through this
              instance (collectively, the "Service"). By creating an account,
              accessing, or using the Service, you agree to these Terms.
            </p>
            <p className="mt-2">
              The person or organization that deploys, configures, or administers
              this instance (the "Instance Operator") is the party offering the
              Service to you. TeichAI distributes Teichat CE software, but TeichAI
              is not the operator of an independently self-hosted deployment unless
              expressly identified as such in a separate notice or agreement. If
              you use the Service on behalf of a company or other entity, you
              represent that you have authority to bind that entity to these Terms.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">2. Eligibility and Accounts</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>You must be at least 13 years old to use the Service</li>
              <li>If you are under the age of majority where you live, you must have permission from a parent or legal guardian</li>
              <li>You must provide accurate account information and keep it reasonably current</li>
              <li>You are responsible for maintaining the confidentiality of your credentials and for activity under your account</li>
              <li>We may enable, disable, or limit registration methods, including password sign-in and third-party sign-in, at any time</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">3. Service Description</h2>
            <p>
              Teichat CE is self-hostable software that provides an interface for
              interacting with one or more AI models and optional tools such as web
              search, uploads, and account integrations. The Service may route your
              prompts, files, and related context to third-party providers selected
              by the Instance Operator or through features you choose to use.
              Features, models, limits, integrations, and data flows may vary by
              deployment and may change over time.
            </p>
            <p className="mt-2">
              The Service may also store conversation state associated with your
              chats, including uploaded attachments, tool-call records, and
              assistant timeline data such as reasoning or content blocks, so chats
              can be rendered, resumed, shared, and managed within the product.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">4. Acceptable Use</h2>
            <p>You may not use the Service to, or attempt to:</p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>Violate any law, regulation, court order, or the rights of others</li>
              <li>Generate, upload, or distribute unlawful, exploitative, fraudulent, defamatory, or infringing content</li>
              <li>Develop or distribute malware, phishing content, credential-harvesting tools, or malicious code</li>
              <li>Stalk, harass, threaten, abuse, dox, or invade another person&apos;s privacy</li>
              <li>Attempt to gain unauthorized access to accounts, systems, models, prompts, secrets, or data belonging to others</li>
              <li>Probe, disrupt, overload, scrape, reverse engineer, or interfere with the Service or its supporting infrastructure except as allowed by applicable law</li>
              <li>Circumvent rate limits, safety controls, account restrictions, billing controls, or access restrictions</li>
              <li>Use the Service to make solely automated decisions in high-risk contexts such as medical diagnosis, legal advice, credit, employment, housing, insurance, or public-sector determinations without qualified human review</li>
              <li>Use the Service in a way that violates the policies or terms of third-party providers supporting the Service</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">5. User Content and License</h2>
            <p>
              You retain any rights you have in prompts, uploads, chat content, and
              other material you submit to the Service ("User Content"). You are
              responsible for ensuring that you have all rights, permissions, and legal
              bases needed to submit User Content and to instruct us to process it.
            </p>
            <p className="mt-2">
              You grant the Instance Operator and its service providers a
              non-exclusive, worldwide, royalty-free license to host, store, copy,
              transmit, display, adapt, and otherwise process User Content as
              necessary to operate, secure, maintain, and provide the Service to
              you, including by sending content to configured hosting, storage,
              search, identity, and AI model providers. This license ends when the
              relevant User Content is deleted from the Service, except to the
              extent retention is required for backups, legal obligations,
              security, or dispute resolution.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">6. AI Features and Output</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>AI output may be incorrect, incomplete, biased, offensive, or unsuitable for your use case</li>
              <li>You are responsible for reviewing and validating output before relying on it or sharing it with others</li>
              <li>The Service is not a substitute for professional advice or qualified human judgment</li>
              <li>Model availability, latency, output style, and provider policies may change without notice</li>
              <li>Third-party providers may apply their own terms, usage policies, retention practices, and model-improvement rules to content processed through their services</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">7. Usage Limits and Access</h2>
            <p>
              The Instance Operator may impose token caps, weekly token quotas,
              rate limits, model restrictions, upload limits, access controls, or
              other fair-use measures. Those limits may vary by user, account
              type, deployment settings, or upstream provider constraints and may
              be changed, suspended, or removed at any time.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">8. Third-Party Services</h2>
            <p>
              The Service depends on third-party services, including AI model
              providers, search providers, identity providers, hosting services,
              and cloud storage providers chosen for this deployment. The
              Instance Operator is responsible for configuring those services for
              the self-hosted environment, and TeichAI is not responsible for
              outages, policy changes, data handling, or other acts or omissions
              of third parties in an independently self-hosted deployment. Your
              use of third-party services may also be subject to separate terms
              and privacy policies.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">9. Privacy</h2>
            <p>
              Your use of the Service is also governed by our{" "}
              <Link href="/legal/privacy" className="text-primary hover:text-primary-hover transition-colors">
                Privacy Policy
              </Link>
              , which describes how personal information is collected, used,
              disclosed, and retained for this deployment.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">10. Suspension and Termination</h2>
            <p>
              The Instance Operator may suspend, restrict, or terminate your
              access to the Service, with or without notice, if it believes you
              violated these Terms, created risk or potential liability,
              interfered with the Service, or if suspension is required by law or
              by a third-party provider. You may stop using the Service at any
              time.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">11. Intellectual Property</h2>
            <p>
              The Teichat CE software, documentation, branding, and other
              materials made available with the Service are owned by their
              respective rights holders and are protected by intellectual property
              laws. Your use of the Service does not transfer ownership of the
              software or any third-party materials, and your use may also be
              subject to separate license terms distributed with this deployment.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">12. Disclaimers</h2>
            <p>
              THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." TO THE FULLEST EXTENT
              PERMITTED BY LAW, WE DISCLAIM ALL WARRANTIES, WHETHER EXPRESS, IMPLIED,
              STATUTORY, OR OTHERWISE, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS
              FOR A PARTICULAR PURPOSE, TITLE, NON-INFRINGEMENT, ACCURACY, QUIET
              ENJOYMENT, AND UNINTERRUPTED OR ERROR-FREE OPERATION.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">13. Limitation of Liability</h2>
            <p>
              TO THE FULLEST EXTENT PERMITTED BY LAW, NEITHER THE INSTANCE
              OPERATOR NOR, SOLELY BY VIRTUE OF MAKING TEICHAT CE AVAILABLE,
              TEICHAI WILL BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL,
              CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF
              PROFITS, REVENUE, DATA, GOODWILL, OR BUSINESS OPPORTUNITIES,
              ARISING OUT OF OR RELATING TO THE SERVICE OR THESE TERMS.
            </p>
            <p className="mt-2">
              TO THE FULLEST EXTENT PERMITTED BY LAW, THE TOTAL LIABILITY OF THE
              INSTANCE OPERATOR FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THE
              SERVICE OR THESE TERMS WILL NOT EXCEED THE GREATER OF (A) THE
              AMOUNT YOU PAID THE INSTANCE OPERATOR FOR THE SERVICE DURING THE 12
              MONTHS BEFORE THE EVENT GIVING RISE TO THE CLAIM OR (B) USD $100.
              IF TEICHAI IS NOT THE INSTANCE OPERATOR, ANY LIABILITY OF TEICHAI
              RELATING TO THE SOFTWARE ITSELF WILL EXIST ONLY TO THE EXTENT
              EXPRESSLY REQUIRED BY APPLICABLE LAW OR A SEPARATE WRITTEN
              AGREEMENT.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">14. Indemnity</h2>
            <p>
              To the extent permitted by law, you will defend, indemnify, and hold
              harmless the Instance Operator, TeichAI, and their respective
              affiliates, personnel, and service providers from claims,
              liabilities, damages, losses, and expenses arising out of or
              related to your User Content, your use of the Service, or your
              violation of these Terms or applicable law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">15. Export and Sanctions Compliance</h2>
            <p>
              You may not use the Service in or for the benefit of any person or entity
              subject to applicable trade embargoes, sanctions, or export restrictions,
              and you may not use the Service in violation of export control laws.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">16. Governing Law and Disputes</h2>
            <p>
              Unless the Instance Operator states otherwise in a separate written
              agreement or applicable law requires otherwise, these Terms are
              governed by the laws of the jurisdiction in which the Instance
              Operator is established, excluding conflict of laws rules. Unless a
              mandatory law requires otherwise, disputes will be resolved in the
              courts located where the Instance Operator is established, and each
              party consents to personal jurisdiction in those courts.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">17. Changes to These Terms</h2>
            <p>
              The Instance Operator may update these Terms from time to time. The
              updated version will be posted here with a revised "Last updated"
              date. If a change is material, the Instance Operator may provide
              additional notice through the Service or by another reasonable
              method. By continuing to use the Service after the effective date
              of the updated Terms, you agree to the revised Terms.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">18. Contact</h2>
            <p>
              Questions about these Terms should be directed to the Instance
              Operator using the support, admin, or legal contact information
              made available for this deployment. If you believe an issue relates
              specifically to TeichAI&apos;s distribution of the Teichat CE
              software rather than this deployed service, use the project or
              repository contact information, if any, made available by TeichAI.
            </p>
          </section>
        </div>

        <div className="mt-12 pt-6 border-t border-border text-sm text-muted-foreground">
          <Link href="/legal/privacy" className="hover:text-foreground transition-colors">
            Privacy Policy
          </Link>
        </div>
      </div>
    </div>
  );
}
