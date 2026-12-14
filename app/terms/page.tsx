import { LegalPage, type LegalSectionContent } from "@/components/legal-page";
import { createSiteMetadata } from "@/lib/site-metadata";

export const metadata = createSiteMetadata({
  title: "Terms and Conditions | SolarShareX",
  description: "Terms for using SolarShareX farm service and equipment coordination tools.",
});

const sections: LegalSectionContent[] = [
  {
    id: "agreement",
    heading: "1. Agreement to these terms",
    paragraphs: [
      "These Terms and Conditions apply when you access or use SolarShareX, including its website, account workspaces, service request tools, equipment and operator features, messages, and related services (together, the “Platform”). By creating an account, selecting the agreement checkbox, or using an account-based feature, you agree to these Terms and the Privacy Policy.",
      "If you use the Platform for a business, cooperative, farm, or other organization, you confirm that you have authority to accept these Terms for it. If you do not agree, do not create an account or use account-based features.",
      "These Terms are a draft for review before publication. They should be checked by Nigerian legal counsel against the legal identity of the service provider and the Platform’s actual commercial arrangements.",
    ],
  },
  {
    id: "eligibility",
    heading: "2. Who may use SolarShareX",
    paragraphs: [
      "You must be legally capable of entering a binding agreement under the law that applies to you. You must provide accurate account information and keep it current. You may not impersonate another person or register for an organization without authority.",
      "SolarShareX supports people involved in farm services, including farmers, booking agents, asset owners, and operators. Some features require a particular role, completed onboarding, or account verification. Access may differ by role and can change as a request or equipment assignment progresses.",
    ],
  },
  {
    id: "accounts",
    heading: "3. Accounts, onboarding, and verification",
    paragraphs: [
      "You are responsible for keeping your sign-in details secure and for activity carried out through your account. Tell us promptly if you believe someone else has accessed it. Do not share passwords or verification materials with another user.",
      "Onboarding may ask for contact details, location, a profile image, identity details, identity documents, or proof of address. Submit only information you are entitled to provide. We may review submissions and approve, decline, or request corrections. Submitting information does not guarantee approval, marketplace listing, an equipment assignment, or a job.",
      "A pending operator invited directly by an asset owner may be able to accept that private invitation and communicate with the owner before public marketplace verification. A pending invitee is not thereby approved for public listing or other restricted features.",
    ],
  },
  {
    id: "platform",
    heading: "4. What the Platform does",
    paragraphs: [
      "SolarShareX provides digital tools for organizing farm service requests and connecting relevant participants. A booking agent may record a farmer’s request, including the service, location, and requested date. Asset owners can review eligible requests and select equipment; where an operator is assigned to the equipment, that operator may carry out the work.",
      "The Platform may show status updates, equipment details, approximate or reported locations, job communications, and agreements. It is a coordination tool. Unless a separate written agreement says otherwise, SolarShareX is not the farmer, booking agent, equipment owner, operator, carrier, or provider of the physical farm service.",
      "A request, listing, invitation, or match is not a promise that equipment or a service will be available, that a job will be accepted, or that work will be completed by a particular time. Availability depends on participants, equipment condition, location, weather, connectivity, and other circumstances.",
    ],
  },
  {
    id: "requests",
    heading: "5. Requests, scheduling, and changes",
    paragraphs: [
      "A person submitting a request must provide a truthful description of the service, work location, and preferred timing. Check these details before submission. A request may be broadcast to relevant asset owners or shown to participants as part of the booking process.",
      "Participants should use the Platform’s request status and messaging features to communicate acceptance, proposed schedules, changes, and completion. A proposed date is not confirmed until the Platform indicates confirmation or the relevant participants otherwise agree. Tell affected participants promptly if access, timing, crop conditions, or the requested work changes.",
      "A participant may be unable to proceed because of equipment failure, weather, safety, access, or other practical constraints. The Platform may provide tools for updates or cancellation, but it does not guarantee that another participant or replacement equipment will be available.",
    ],
  },
  {
    id: "equipment",
    heading: "6. Equipment owners and operators",
    paragraphs: [
      "An asset owner is responsible for providing accurate equipment descriptions, setting availability honestly, maintaining equipment in a safe and serviceable condition, and ensuring any operator has the required permission and competence. An owner may choose to operate equipment personally or assign an operator, as supported by the Platform.",
      "An operator must accept only work they are qualified, authorized, and able to perform. Operators must follow applicable laws, safety procedures, equipment instructions, and reasonable directions at the work site. Do not operate equipment when impaired, unsafe, or without required training or protective equipment.",
      "Equipment location, power, availability, and other telemetry may be delayed, incomplete, or unavailable. Where equipment is connected to an external IoT service, displayed readings depend on the device, network, and provider. Do not rely on a reading as a substitute for an on-site safety check.",
    ],
  },
  {
    id: "agreements",
    heading: "7. Participant agreements and communications",
    paragraphs: [
      "Owners and operators may use the Platform to discuss terms and create an equipment assignment agreement. Read an agreement before signing it. A digital signature submitted through the Platform is intended to show your agreement to that document. When both parties sign, the Platform may mark the agreement active or locked according to its workflow.",
      "An agreement between participants is separate from these Terms and may govern their commercial relationship. It does not make SolarShareX a party to that agreement. Participants are responsible for confirming that their agreement accurately records their terms, responsibilities, revenue share, and any safety or insurance arrangements.",
      "Messages and notifications are intended for coordination. Do not use them to send passwords, full payment-card details, or information you are not authorized to share. Notifications can be delayed or disabled by device, network, or preference settings.",
    ],
  },
  {
    id: "fees",
    heading: "8. Prices, payments, and records",
    paragraphs: [
      "Any price, fee, charge, wallet balance, or transaction information that applies to a particular feature will be presented in the Platform or in a separate agreement. Review the amount, currency, recipient, and terms before confirming a transaction. These Terms do not create a fee or payment obligation that has not been shown to you or agreed separately.",
      "Participants are responsible for agreeing who will pay for a service and how payment will be made. Do not treat a request, job status, or displayed account record alone as proof that a participant has paid or that funds have settled.",
    ],
  },
  {
    id: "acceptable-use",
    heading: "9. Acceptable use and user content",
    paragraphs: [
      "Use the Platform only for lawful farm-service and account purposes. You must not interfere with the Platform, attempt to access another person’s account or data, submit fraudulent or misleading information, misuse identity documents, harass another participant, upload malicious code, or use the Platform to violate another person’s rights.",
      "You retain rights you have in information, photographs, documents, and other content you submit. You give SolarShareX permission to host, process, display, and share that content as needed to provide the Platform, verify accounts, coordinate requests, support agreements, maintain security, and meet legal obligations. This permission ends when the content is deleted, except where retention is needed for a permitted purpose or required by law.",
      "You must have the rights and permissions needed to submit content, including permission from people shown in photographs or named in documents. Do not upload another person’s identity or address records unless you are authorized and the Platform requests them for a legitimate process.",
    ],
  },
  {
    id: "suspension",
    heading: "10. Access, suspension, and termination",
    paragraphs: [
      "You may stop using the Platform and request account closure by contacting hello@solarsharex.com. Closing an account does not automatically cancel an outstanding job or agreement; contact the other participants and follow any separate terms that apply.",
      "We may restrict or suspend access where reasonably necessary to protect users, investigate suspected misuse, enforce these Terms, preserve Platform security, or comply with law. Where appropriate and lawful, we will provide notice and an opportunity to address the issue. We may remove content that appears unlawful, unsafe, or inconsistent with these Terms.",
      "Some information may remain after account closure where it is needed to complete a transaction, resolve a dispute, keep required records, enforce an agreement, or meet legal obligations. See the Privacy Policy for more information.",
    ],
  },
  {
    id: "availability",
    heading: "11. Platform availability and disclaimers",
    paragraphs: [
      "We work to keep the Platform available, but access may be interrupted for maintenance, security, provider outages, network limitations, or circumstances beyond our control. We may change or discontinue a feature, with notice where reasonably practicable.",
      "To the extent permitted by applicable law, the Platform is provided on an “as available” basis. We do not warrant that every listing, match, device reading, map position, message, or status will be accurate, current, uninterrupted, or suitable for a particular decision. Verify important service, location, equipment, and safety details directly with the relevant participant.",
      "Nothing in these Terms removes a consumer or other right that cannot lawfully be excluded or limited.",
    ],
  },
  {
    id: "liability",
    heading: "12. Responsibility and liability",
    paragraphs: [
      "You are responsible for your decisions, the information you submit, and your conduct toward other participants. Farmers, booking agents, owners, and operators remain responsible for their own agreements, permissions, equipment, work-site access, safety decisions, and legal obligations.",
      "To the extent permitted by applicable law, SolarShareX is not responsible for indirect or consequential loss, lost profits, crop loss, business interruption, or a participant’s acts or omissions. This does not exclude responsibility for matters that the law does not allow us to exclude, including liability arising from fraud, willful misconduct, or any non-excludable statutory right.",
      "You agree to address claims arising from your unlawful use of the Platform or your breach of these Terms, except to the extent a claim results from SolarShareX’s own conduct or applicable law does not permit that responsibility to be shifted.",
    ],
  },
  {
    id: "law",
    heading: "13. Governing law and disputes",
    paragraphs: [
      "These Terms are intended to be governed by the laws of the Federal Republic of Nigeria, subject to any mandatory consumer protection or other rights that apply to you. The appropriate Nigerian courts may hear disputes concerning these Terms.",
      "Before starting formal proceedings, contact us at hello@solarsharex.com with a description of the issue and the outcome you are seeking. This request does not prevent you from exercising a legal right or filing a claim within an applicable deadline.",
    ],
  },
  {
    id: "changes",
    heading: "14. Changes and contact",
    paragraphs: [
      "We may update these Terms when the Platform or applicable requirements change. We will update the effective date and, where a change is material, provide notice through the Platform or another reasonable channel. Continued use after an update takes effect means you accept the revised Terms to the extent permitted by law.",
      "For questions about these Terms, account access, or a Platform issue, contact hello@solarsharex.com.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms and Conditions"
      intro="These Terms explain the rules for using SolarShareX and the responsibilities that apply to people using its farm-service and equipment coordination features."
      sections={sections}
      otherPolicy={{ href: "/privacy", label: "Privacy Policy" }}
    />
  );
}
