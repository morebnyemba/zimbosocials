import MarketingLayout from "@/Layouts/MarketingLayout"
import { LegalDoc, PageHero } from "@/Components/Marketing/Kit"

const sections = [
  { title: "Information We Collect", body: "We may collect name, email, order history, account activity, and payment references required to operate and support the platform." },
  { title: "How We Use Information", body: "We use collected data to process orders, manage wallet funding, provide support, improve service quality, and detect abuse or fraud." },
  { title: "Data Protection", body: "We apply reasonable organizational and technical safeguards to reduce risk and protect user account information and payment references." },
  { title: "Privacy Contact", body: "For privacy-related questions or requests, contact support@zimsocials.co.zw and include sufficient context for your request." }
]

export default function PrivacyPage() {
  return (
    <MarketingLayout
      title="Privacy Policy - Zimbo Socials"
      description="Read how Zimbo Socials collects, uses, and protects personal and account data."
      seoPath="/privacy-policy"
      keywords={["privacy policy", "data protection", "Zimbo Socials privacy"]}
    >
      <PageHero
        eyebrow="Privacy policy"
        title="How we collect, use, and protect your information."
        subtitle="A plain-language summary of the data we use to run the platform and support orders safely."
      />
      <LegalDoc sections={sections} />
    </MarketingLayout>
  )
}
