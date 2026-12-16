// Public: the link sent in the first chat. The wording needs a lawyer's review.
import { notFound } from "next/navigation";
import { createClient } from "@/lib/db/server";

const NOTICE = {
  en: {
    title: "Privacy notice",
    lines: [
      "We collect your name, phone number or WhatsApp ID, the names of family members you add, and your appointments.",
      "We use them only to book and manage appointments and to send you messages about them.",
      "We do not ask for symptoms, reports or prescriptions. Please do not send them.",
      "Data is stored in India. WhatsApp (Meta) and our service providers may process some of it outside India.",
      "To stop messages, send STOP. To see, correct or delete your data, choose Talk to staff or call the clinic.",
    ],
  },
  hi: {
    title: "गोपनीयता सूचना",
    lines: [
      "हम आपका नाम, फ़ोन नंबर या WhatsApp आईडी, आपके जोड़े गए परिवार के सदस्यों के नाम और आपके अपॉइंटमेंट रखते हैं।",
      "इनका उपयोग केवल अपॉइंटमेंट बुक करने, संभालने और उनके संदेश भेजने के लिए होता है।",
      "हम बीमारी के लक्षण, रिपोर्ट या पर्चे नहीं माँगते। कृपया उन्हें न भेजें।",
      "डेटा भारत में रखा जाता है। WhatsApp (Meta) और हमारे सेवा प्रदाता इसका कुछ हिस्सा भारत के बाहर संसाधित कर सकते हैं।",
      "संदेश बंद करने के लिए STOP भेजें। अपना डेटा देखने, सुधारने या हटाने के लिए स्टाफ़ से बात करें या क्लिनिक को फ़ोन करें।",
    ],
  },
};

export default async function PrivacyPage({ params, searchParams }: PageProps<"/c/[slug]/privacy">) {
  const { slug } = await params;
  const notice = (await searchParams).lang === "hi" ? NOTICE.hi : NOTICE.en;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_clinic", { p_slug: slug });
  if (error) throw error;
  const clinic = data[0];
  if (!clinic) notFound();

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold tracking-tight">
        {notice.title}: {clinic.name}
      </h1>
      {notice.lines.map((line) => (
        <p key={line} className="text-sm">
          {line}
        </p>
      ))}
      {clinic.phone && <p className="text-sm">{clinic.phone}</p>}
    </main>
  );
}
