// The public pages patients can read. A starting text: the clinic's lawyer must
// review it. Change the version date whenever the meaning changes.
export const VERSION = "22 December 2026";

export type Clinic = { name: string; phone: string; address: string; privacy_contact: string };
export type Policy = { title: string; other: string; sections: [heading: string, lines: string[]][] };

const contact = (c: Clinic) => [c.privacy_contact, c.phone].filter(Boolean).join(", ");

export const privacy = {
  en: (c: Clinic): Policy => ({
    title: "Privacy notice",
    other: "Booking terms",
    sections: [
      ["Who we are", [`${c.name} decides how your data is used and is responsible for it.`, c.address].filter(Boolean)],
      ["What we collect", ["Your phone number or WhatsApp ID.", "Your name and the names of family members you add, how they are related to you, whether they are under 18, and a birth year if you give it.", "Your appointments: doctor, service, date, time and fee.", "Your choices about messages, and when you made them."]],
      ["Why", ["To book, change and remind you about appointments, and to keep the clinic's records. Nothing else. We do not sell your data or use it for advertising."]],
      ["Health details", ["We do not ask for symptoms, reports or prescriptions. Please do not send them. Text you type in the chat is not kept after it has been answered, except names you give for booking."]],
      ["Who else handles it", ["WhatsApp (Meta) carries the messages. Our software, hosting and error monitoring providers process data for us. The database is in India; some providers may process data outside India."]],
      ["How long", ["Chat records are deleted after one year. Appointment records are kept while the clinic needs them for your care and its accounts, or as the law requires."]],
      ["Children", ["A parent or guardian must book for anyone under 18."]],
      ["Your choices and rights", ["Send STOP to end messages, and START to get them again.", "You can ask to see, correct or erase your data, withdraw your agreement, or name someone to act for you if you cannot.", `Ask us: ${contact(c)}. We answer within 30 days.`, "If our answer does not solve it, you can complain to the Data Protection Board of India."]],
    ],
  }),
  hi: (c: Clinic): Policy => ({
    title: "गोपनीयता सूचना",
    other: "बुकिंग की शर्तें",
    sections: [
      ["हम कौन हैं", [`आपके डेटा के उपयोग का निर्णय और उसकी ज़िम्मेदारी ${c.name} की है।`, c.address].filter(Boolean)],
      ["हम क्या रखते हैं", ["आपका फ़ोन नंबर या WhatsApp आईडी।", "आपका नाम और आपके जोड़े गए परिवार के सदस्यों के नाम, आपसे रिश्ता, 18 से कम होने की जानकारी, और जन्म वर्ष यदि आप दें।", "आपके अपॉइंटमेंट: डॉक्टर, सेवा, तारीख, समय और फ़ीस।", "संदेशों के बारे में आपकी सहमति और उसका समय।"]],
      ["क्यों", ["अपॉइंटमेंट बुक करने, बदलने, याद दिलाने और क्लिनिक के रिकॉर्ड के लिए। और किसी काम के लिए नहीं। हम आपका डेटा बेचते नहीं, न विज्ञापन में उपयोग करते हैं।"]],
      ["बीमारी की जानकारी", ["हम लक्षण, रिपोर्ट या पर्चे नहीं माँगते। कृपया उन्हें न भेजें। चैट में लिखा गया पाठ जवाब देने के बाद नहीं रखा जाता, बुकिंग के लिए दिए गए नामों को छोड़कर।"]],
      ["और कौन संभालता है", ["संदेश WhatsApp (Meta) पहुँचाता है। हमारे सॉफ़्टवेयर, होस्टिंग और त्रुटि निगरानी प्रदाता हमारे लिए डेटा संसाधित करते हैं। डेटाबेस भारत में है; कुछ प्रदाता भारत के बाहर संसाधित कर सकते हैं।"]],
      ["कब तक", ["चैट रिकॉर्ड एक साल बाद हटा दिए जाते हैं। अपॉइंटमेंट रिकॉर्ड तब तक रहते हैं जब तक क्लिनिक को आपके इलाज और हिसाब के लिए या कानून के अनुसार ज़रूरत हो।"]],
      ["बच्चे", ["18 से कम उम्र वालों के लिए माता-पिता या अभिभावक को बुक करना होता है।"]],
      ["आपके विकल्प और अधिकार", ["संदेश बंद करने के लिए STOP और फिर शुरू करने के लिए START भेजें।", "आप अपना डेटा देखने, सुधारने या हटाने, सहमति वापस लेने, या अपनी ओर से कार्य करने के लिए किसी को नामित करने का अनुरोध कर सकते हैं।", `संपर्क करें: ${contact(c)}। हम 30 दिन के भीतर जवाब देते हैं।`, "यदि हमारे जवाब से हल न हो, तो आप भारत के डेटा संरक्षण बोर्ड में शिकायत कर सकते हैं।"]],
    ],
  }),
};

export const terms = {
  en: (c: Clinic): Policy => ({
    title: "Booking terms",
    other: "Privacy notice",
    sections: [
      ["What this service does", [`An automated assistant books, moves and cancels appointments at ${c.name}. It is not a doctor and gives no medical advice.`]],
      ["Emergencies", ["Do not use this chat for an emergency. Call 112 or go to the nearest hospital."]],
      ["Appointments", ["A booking holds a time for you; the doctor may still run late. Please arrive a few minutes early.", "If you cannot come, cancel or move your appointment in the chat or call us."]],
      ["Fees", ["The fee shown is paid at the clinic."]],
      ["Messages", ["We send messages about your appointments. Send STOP to end them."]],
      ["Questions and complaints", [contact(c)]],
    ],
  }),
  hi: (c: Clinic): Policy => ({
    title: "बुकिंग की शर्तें",
    other: "गोपनीयता सूचना",
    sections: [
      ["यह सेवा क्या करती है", [`एक स्वचालित सहायक ${c.name} के अपॉइंटमेंट बुक, बदलता और रद्द करता है। यह डॉक्टर नहीं है और इलाज की सलाह नहीं देता।`]],
      ["आपात स्थिति", ["आपात स्थिति में इस चैट का उपयोग न करें। 112 पर फ़ोन करें या नज़दीकी अस्पताल जाएँ।"]],
      ["अपॉइंटमेंट", ["बुकिंग आपके लिए समय रखती है; फिर भी डॉक्टर को देर हो सकती है। कृपया कुछ मिनट पहले आएँ।", "यदि न आ सकें, तो चैट में रद्द करें या समय बदलें, या फ़ोन करें।"]],
      ["फ़ीस", ["दिखाई गई फ़ीस क्लिनिक पर देनी होती है।"]],
      ["संदेश", ["हम आपके अपॉइंटमेंट के संदेश भेजते हैं। बंद करने के लिए STOP भेजें।"]],
      ["सवाल और शिकायत", [contact(c)]],
    ],
  }),
};
