import MarketingLayout from "@/Layouts/MarketingLayout"
import { LegalDoc, PageHero } from "@/Components/Marketing/Kit"

const terms = [
  { title: "Account Responsibilities", body: "You must provide accurate account information, keep credentials secure, and remain responsible for all activity performed through your account." },
  { title: "Lawful and Constitutional Use", body: "Use of this platform must comply with the laws of Zimbabwe and constitutional rights, including lawful conduct, dignity, privacy, and non-abuse of digital systems." },
  { title: "Prohibited Conduct", body: "You may not use Zimbo Socials for fraud, misinformation campaigns, impersonation, unlawful political manipulation, hate speech, harassment, or any activity that violates platform rules or Zimbabwean law." },
  { title: "Payments, Wallets, and Refunds", body: "Funds added to your wallet are applied to services on the platform. Refund decisions are discretionary, based on service state, delivery progress, and abuse-screening outcomes." },
  { title: "Suspension and Termination Rights", body: "We may suspend, limit, or terminate accounts and reject or cancel orders where risk, non-compliance, policy breaches, or legal concerns are identified." },
  { title: "Limitation of Liability", body: "Services are provided on an as-available basis. To the maximum extent permitted by Zimbabwean law, Zimbo Socials is not liable for indirect, incidental, reputational, or consequential losses." },
  { title: "Indemnity", body: "You agree to indemnify and hold Zimbo Socials, its team, and partners harmless against claims, damages, penalties, and legal costs resulting from your unlawful use or breach of these terms." },
  { title: "Governing Law and Disputes", body: "These terms are governed by the laws of Zimbabwe. Unless otherwise required by law, disputes fall under the jurisdiction of competent courts in Zimbabwe." },
  { title: "Policy Updates", body: "We may update these terms to reflect legal, regulatory, operational, or security changes. Continued use after updates constitutes acceptance of the revised terms." }
]

export default function TermsPage() {
  return (
    <MarketingLayout
      title="Terms of Service - Zimbo Socials"
      description="Review Zimbo Socials terms of service, user obligations, and legal framework under Zimbabwean law."
      seoPath="/terms-of-service"
      keywords={["terms of service", "Zimbo Socials terms", "Zimbabwe digital services law"]}
    >
      <PageHero
        eyebrow="Terms of service"
        title="Platform rules for responsible use of Zimbo Socials."
        subtitle="These terms define legal use, risk allocation, and user obligations under Zimbabwean law and constitutional principles."
      />
      <LegalDoc
        sections={terms}
        note="This page is a simplified summary of platform terms. For formal legal reliance, users should keep records of the latest published version."
      />
    </MarketingLayout>
  )
}
