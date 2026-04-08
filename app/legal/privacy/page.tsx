import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Privacy Policy",
};

const LAST_UPDATED = "April 6, 2026";

export default function PrivacyPolicyPage() {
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

        <h1 className="text-3xl font-bold tracking-tight mb-2">Privacy Policy</h1>
        <p className="text-muted-foreground mb-10">Last updated: {LAST_UPDATED}</p>

        <div className="prose prose-invert prose-sm max-w-none space-y-8 text-foreground/80">
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">1. Scope and Instance Operator</h2>
            <p>
              This Privacy Policy applies to this deployment of Teichat Community
              Edition ("Teichat CE"). It explains how personal information may be
              collected, used, disclosed, and retained when you access or use the
              service, including account registration, chat features, file
              uploads, and optional third-party integrations.
            </p>
            <p className="mt-2">
              In a self-hosted deployment, the person or organization that
              deploys and administers the instance (the "Instance Operator") is
              generally the data controller, business, or other party
              responsible for personal information processed through the service.
              TeichAI distributes Teichat CE software, but TeichAI is not the
              controller for an independently self-hosted deployment unless
              TeichAI is expressly identified as the operator in a separate
              notice or written agreement.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">2. Information We Collect</h2>

            <h3 className="text-base font-medium text-foreground mt-4 mb-2">Account and Profile Information</h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>Email address</li>
              <li>Display name or profile name you choose to provide</li>
              <li>Hashed password for password-based accounts</li>
              <li>Third-party sign-in identifiers and profile details, such as Hugging Face account identifiers and usernames, when enabled</li>
            </ul>

            <h3 className="text-base font-medium text-foreground mt-4 mb-2">Content You Submit</h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>Prompts, chat messages, and AI-generated responses stored in your chat history</li>
              <li>Chat titles, timestamps, selected model, tool-call metadata, assistant timeline data, and other conversation state needed to render, resume, or export chats</li>
              <li>Images or other files you upload, plus file metadata such as content hash, storage key, upload time, and ownership information</li>
              <li>Search queries and search results when you enable web search or similar tools</li>
            </ul>

            <h3 className="text-base font-medium text-foreground mt-4 mb-2">Usage and Security Information</h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>Usage-log entries, including prompt, completion, and total token counts, used to measure consumption and enforce rate or fairness limits</li>
              <li>Authentication and session data, including signed tokens and cookies necessary to keep you signed in and to secure account-linking flows</li>
              <li>Technical request metadata that our hosting, storage, CDN, logging, and security providers may process automatically, such as IP address, user agent, and request timestamps</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">3. Sources of Information</h2>
            <p>We collect information:</p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>Directly from you when you create an account, submit prompts, upload files, or contact us</li>
              <li>From third-party identity providers when you sign in or link an account through an enabled OAuth integration</li>
              <li>Automatically from your use of the service and from the infrastructure and providers used to host, secure, and operate it</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">4. How We Use Information</h2>
            <p>We use personal information to:</p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>Create and manage accounts, authenticate users, and maintain secure sessions</li>
              <li>Store chats, render conversation history, support uploads, and provide requested features</li>
              <li>Transmit prompts, images, and related context to configured third-party AI model providers to generate responses</li>
              <li>Send search queries to third-party search providers when you enable search features</li>
              <li>Prevent abuse, enforce usage limits, monitor reliability, and protect the service, infrastructure, and other users</li>
              <li>Administer the self-hosted deployment, including configuration, troubleshooting, backups, and operational support</li>
              <li>Comply with legal obligations and enforce applicable terms, policies, and acceptable use rules</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">5. How We Disclose Information</h2>
            <p>We may disclose personal information to the following categories of recipients:</p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>AI model and inference providers that process prompts, uploads, and conversation context on our behalf or at your direction</li>
              <li>Search providers that process search queries and return search results when search is enabled</li>
              <li>Identity and OAuth providers used for sign-in or account-linking features</li>
              <li>Hosting, database, storage, caching, logging, security, and infrastructure vendors that support the service</li>
              <li>The Instance Operator, system administrators, and personnel or contractors acting on their behalf who need access to operate, secure, support, or investigate the deployment</li>
              <li>Professional advisors, regulators, law enforcement, or transaction counterparties where required or permitted by law</li>
            </ul>
            <p className="mt-2">
              A standard self-hosted Teichat CE deployment does not send personal
              information to TeichAI solely because the software is used.
              However, this deployment may disclose information to configured
              third-party providers and infrastructure vendors as described above.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">6. Cookies and Similar Technologies</h2>
            <p>
              Teichat uses cookies and similar technologies that are reasonably
              necessary to operate the service, keep you signed in, protect account
              actions, and support OAuth or account-linking flows. Some hosting or
              infrastructure providers may also use logs, cache headers, and
              similar technologies for security, performance, and
              troubleshooting, depending on how the Instance Operator has
              configured the deployment.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">7. Data Retention</h2>
            <p>
              The Instance Operator determines retention and deletion practices
              for this deployment, subject to system configuration, legal
              obligations, and operational needs. Personal information is
              generally retained for as long as reasonably necessary for the
              purposes described in this policy, including to provide the
              service, maintain security, resolve disputes, enforce agreements,
              and satisfy legal obligations.
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>Account information is typically retained while your account remains active and for a reasonable period afterward</li>
              <li>Chats, uploads, and stored conversation state are generally retained until you delete them, your account is deleted, or the Instance Operator removes them under its retention rules</li>
              <li>Usage and security logs may remain for abuse prevention, operational analytics, backup, and audit purposes even if older entries are no longer needed for active rate limiting</li>
              <li>Deleted data may persist for a limited period in backups, caches, and disaster-recovery systems before those systems rotate out the data</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">8. Data Security</h2>
            <p>
              Teichat CE includes technical and organizational measures designed
              to help protect personal information, such as hashed passwords,
              access controls, signed session tokens, file-type validation, and
              restricted access to user-owned resources. The actual security of a
              self-hosted deployment depends on how the Instance Operator
              configures and maintains its infrastructure. No method of
              transmission or storage is completely secure, and we cannot
              guarantee absolute security.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">9. International Processing</h2>
            <p>
              Depending on where the Instance Operator and its third-party model,
              storage, identity, and search providers operate, your information
              may be processed in countries other than where you live. Where
              required, the Instance Operator is responsible for implementing
              appropriate safeguards for international transfers.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">10. Your Rights and Choices</h2>
            <p>
              Depending on your location, you may have rights to access, correct,
              delete, export, or restrict the use of your personal information, or to
              object to certain processing. You may also have the right to appeal a
              denial of a privacy request.
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-2">
              <li>You may delete individual chats and uploaded files through available product controls</li>
              <li>You may unlink supported third-party accounts where that feature is available</li>
              <li>You may delete your account from Settings using your authenticated session</li>
              <li>For legal rights requests, contact the Instance Operator using the support or admin channel made available for the service</li>
            </ul>
            <p className="mt-2">
              The Instance Operator may need to verify your identity before
              fulfilling certain requests, and may deny or limit a request where
              permitted by law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">11. Account and Content Deletion</h2>
            <p>
              You can delete individual chats and their associated messages at any time through
              the application interface. You can also delete uploaded files through Settings.
              Permanently deleting your account from Settings removes your chats, uploads,
              usage history, and account information from the active deployment,
              subject to backup retention, audit logging, and other limited
              retention described in this policy.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">12. Changes to This Policy</h2>
            <p>
              The Instance Operator may update this Privacy Policy from time to
              time. The updated version will be posted here with a revised "Last
              updated" date. If material changes are made, the Instance Operator
              may also provide additional notice through the service or by
              another reasonable method where required by law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">13. Contact</h2>
            <p>
              Questions, complaints, and privacy requests should be sent to the
              Instance Operator using the support contact, admin notice, legal
              notice, or other contact information provided with this deployment.
              Questions about TeichAI&apos;s distribution of the software itself
              should use any public project or repository contact information
              made available by TeichAI.
            </p>
          </section>
        </div>

        <div className="mt-12 pt-6 border-t border-border text-sm text-muted-foreground">
          <Link href="/legal/terms" className="hover:text-foreground transition-colors">
            Terms of Service
          </Link>
        </div>
      </div>
    </div>
  );
}
