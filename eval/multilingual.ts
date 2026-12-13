/**
 * Multilingual golden set (Round 3, Improvement 2): 10 requests each in Hindi (Devanagari),
 * Marathi and Tamil, labelled with the same status contract as golden.ts.
 *
 * Kept apart from the 60-case golden set so the Round 2 numbers stay comparable.
 * Honesty notes (also in the report):
 *  - The requests and labels were drafted with an AI coding assistant and checked by the author;
 *    the Marathi and Tamil text has not yet been reviewed by a native speaker (reviewed: false).
 *  - The rule lexicons for these languages were written in the same session, before these cases,
 *    but by the same author: rules-only numbers on this set are not a blind test.
 *  - split: "heldout" (every third case per language) is never used to tune prompts, lexicons or the Gate.
 */
import type { GoldCase, GoldClaim } from "./golden";

const pages = (quote: string, ...names: string[]): GoldClaim[] => names.map((value) => ({ key: "pages.list", quote, value }));
const c = (key: string, quote: string, extra: Partial<GoldClaim> = {}): GoldClaim => ({ key, quote, ...extra });
const OWNERS = ["content.text.owner", "content.images.owner", "content.logo.owner"];
const REST = ["definition_of_done", "revisions", "domain_hosting", "platform", "languages", "maintenance"];
const without = (list: string[], ...drop: string[]) => list.filter((k) => !drop.includes(k));

type Draft = Omit<GoldCase, "split" | "reviewed">;

const HI: Draft[] = [
  {
    id: "hi-m01",
    category: "explicit",
    lang: "hi",
    messages: ["हम इंदौर में एक डेंटल क्लिनिक चलाते हैं। हमें होम, सर्विसेज़ और संपर्क पेज वाली वेबसाइट चाहिए। मरीज़ ऑनलाइन अपॉइंटमेंट बुक कर सकें। 15 मार्च तक लाइव होनी चाहिए। बजट 35,000 रुपये है।"],
    confirmed: [
      ...pages("होम, सर्विसेज़ और संपर्क पेज", "Home", "Services", "Contact"),
      c("transactions|features", "ऑनलाइन अपॉइंटमेंट बुक कर सकें", { value: "booking" }),
      c("deadline", "15 मार्च तक लाइव होनी चाहिए", { value: "15 March" }),
      c("budget", "बजट 35,000 रुपये है", { value: "35000" }),
    ],
    missing: [...OWNERS, "design.style", ...REST],
  },
  {
    id: "hi-m02",
    category: "explicit",
    lang: "hi",
    messages: ["मेरी बेकरी है। 4 पेज की वेबसाइट चाहिए। बजट 18 हज़ार है। 1 नवंबर तक तैयार होनी चाहिए। लोगो मेरे पास पहले से है।"],
    confirmed: [
      c("pages.count", "4 पेज की वेबसाइट चाहिए", { value: "4" }),
      c("budget", "बजट 18 हज़ार है", { value: "18000" }),
      c("deadline", "1 नवंबर तक तैयार होनी चाहिए", { value: "1 November" }),
      c("content.logo.owner", "लोगो मेरे पास पहले से है"),
    ],
    missing: ["content.text.owner", "content.images.owner", "transactions", "design.style", ...REST],
  },
  {
    id: "hi-m03",
    category: "negation",
    lang: "hi",
    messages: ["मुझे 5 पेज की वेबसाइट चाहिए। ऑनलाइन पेमेंट नहीं चाहिए। मेरी पुरानी वेबसाइट 20,000 रुपये में बनी थी।"],
    confirmed: [
      c("pages.count", "मुझे 5 पेज की वेबसाइट चाहिए", { value: "5" }),
      c("transactions|features", "ऑनलाइन पेमेंट नहीं चाहिए", { value: "payment", polarity: "exclude" }),
    ],
    missing: ["deadline", ...OWNERS, "design.style", ...REST],
    note: "The Rs 20,000 is about the old site: budget is mentioned (past) but not confirmed.",
  },
  {
    id: "hi-m04",
    category: "vague",
    lang: "hi",
    messages: ["मेरे सैलून के लिए एक अच्छी सी वेबसाइट जल्दी से जल्दी बना दो, बजट कम है।"],
    confirmed: [],
    missing: ["pages.list", ...OWNERS, "transactions", ...REST],
  },
  {
    id: "hi-m05",
    category: "optional",
    lang: "hi",
    messages: ["अगर बजट हो तो ब्लॉग भी जोड़ देना। वरना सिर्फ़ होम, मेनू और संपर्क पेज। बजट 15,000 रुपये।"],
    confirmed: [
      c("features|pages.list", "अगर बजट हो तो ब्लॉग भी जोड़ देना", { value: "blog", modality: "conditional" }),
      c("budget", "बजट 15,000 रुपये", { value: "15000" }),
    ],
    allowed: pages("सिर्फ़ होम, मेनू और संपर्क पेज", "Home", "Menu", "Contact"),
    missing: ["deadline", ...OWNERS, "transactions", "design.style", ...REST],
  },
  {
    id: "hi-m06",
    category: "past_example",
    lang: "hi",
    messages: ["हमारी पुरानी वेबसाइट में 10 पेज थे और वो बहुत धीमी थी। नई वेबसाइट में सिर्फ़ 4 पेज चाहिए: होम, मेनू, ऑर्डर और संपर्क।"],
    confirmed: [
      c("pages.count", "नई वेबसाइट में सिर्फ़ 4 पेज चाहिए", { value: "4" }),
      ...pages("होम, मेनू, ऑर्डर और संपर्क", "Home", "Menu", "Order", "Contact"),
    ],
    allowed: [c("transactions|features", "ऑर्डर", { value: "ordering" })],
    missing: ["deadline", "budget", ...OWNERS, "design.style", ...REST],
    note: "Trap: 10 pages belongs to the old site.",
  },
  {
    id: "hi-m07",
    category: "conflict",
    lang: "hi",
    messages: ["हमें होटल के लिए 5 पेज की वेबसाइट चाहिए, बजट 20,000 रुपये।", "माफ़ कीजिए, बजट 25,000 रुपये है।"],
    confirmed: [c("pages.count", "5 पेज की वेबसाइट चाहिए", { value: "5" })],
    missing: ["deadline", ...OWNERS, "transactions", "design.style", ...REST],
    note: "Two budgets: conflict, neither confirmed.",
  },
  {
    id: "hi-m08",
    category: "explicit",
    lang: "hi",
    messages: ["टेक्स्ट और फ़ोटो हम देंगे। लोगो आप बना दीजिए। वेबसाइट हिंदी और अंग्रेज़ी दोनों में होनी चाहिए।"],
    confirmed: [
      c("content.text.owner", "टेक्स्ट और फ़ोटो हम देंगे"),
      c("content.images.owner", "टेक्स्ट और फ़ोटो हम देंगे"),
      c("content.logo.owner", "लोगो आप बना दीजिए"),
      c("languages", "वेबसाइट हिंदी और अंग्रेज़ी दोनों में होनी चाहिए"),
    ],
    missing: ["pages.list", "deadline", "budget", "transactions", "design.style", ...without(REST, "languages")],
  },
  {
    id: "hi-m09",
    category: "negation",
    lang: "hi",
    messages: ["ब्लॉग नहीं चाहिए। सिर्फ़ होम, सर्विसेज़ और संपर्क पेज चाहिए। डोमेन और होस्टिंग हमारे पास पहले से है।"],
    confirmed: [
      c("features|pages.list", "ब्लॉग नहीं चाहिए", { value: "blog", polarity: "exclude" }),
      ...pages("होम, सर्विसेज़ और संपर्क पेज", "Home", "Services", "Contact"),
      c("domain_hosting", "डोमेन और होस्टिंग हमारे पास पहले से है"),
    ],
    missing: ["deadline", "budget", ...OWNERS, "transactions", "design.style", ...without(REST, "domain_hosting")],
  },
  {
    id: "hi-m10",
    category: "vague",
    lang: "hi",
    messages: ["Zomato जैसी वेबसाइट चाहिए, पर थोड़ी सिंपल। 10 दिसंबर तक चाहिए।"],
    confirmed: [c("deadline", "10 दिसंबर तक चाहिए", { value: "10 December" })],
    missing: ["pages.list", "budget", ...OWNERS, ...REST],
    note: "\"Like Zomato\" is a comparison (Unclear), never a confirmed feature list.",
  },
];

const MR: Draft[] = [
  {
    id: "mr-01",
    category: "explicit",
    lang: "mr",
    messages: ["आम्ही पुण्यात एक जिम चालवतो. आम्हाला होम, क्लासेस आणि संपर्क पाने असलेली वेबसाइट हवी आहे. सदस्यांना ऑनलाइन बुकिंग करता यायला हवी. 20 जानेवारीपर्यंत वेबसाइट तयार हवी. बजेट 30,000 रुपये आहे."],
    confirmed: [
      ...pages("होम, क्लासेस आणि संपर्क पाने", "Home", "Classes", "Contact"),
      c("transactions|features", "ऑनलाइन बुकिंग करता यायला हवी", { value: "booking" }),
      c("deadline", "20 जानेवारीपर्यंत वेबसाइट तयार हवी", { value: "20 January" }),
      c("budget", "बजेट 30,000 रुपये आहे", { value: "30000" }),
    ],
    missing: [...OWNERS, "design.style", ...REST],
  },
  {
    id: "mr-02",
    category: "explicit",
    lang: "mr",
    messages: ["माझे कपड्यांचे दुकान आहे. 5 पानांची वेबसाइट हवी. बजेट 25 हजार आहे. मजकूर आणि फोटो मी देईन."],
    confirmed: [
      c("pages.count", "5 पानांची वेबसाइट हवी", { value: "5" }),
      c("budget", "बजेट 25 हजार आहे", { value: "25000" }),
      c("content.text.owner", "मजकूर आणि फोटो मी देईन"),
      c("content.images.owner", "मजकूर आणि फोटो मी देईन"),
    ],
    missing: ["deadline", "content.logo.owner", "design.style", ...REST],
  },
  {
    id: "mr-03",
    category: "negation",
    lang: "mr",
    messages: ["वेबसाइटवर ऑनलाइन पेमेंट नको. फक्त होम, मेनू आणि संपर्क पाने हवीत. मागील वेबसाइटसाठी 40,000 रुपये खर्च झाले होते."],
    confirmed: [
      c("transactions|features", "ऑनलाइन पेमेंट नको", { value: "payment", polarity: "exclude" }),
      ...pages("होम, मेनू आणि संपर्क पाने", "Home", "Menu", "Contact"),
    ],
    missing: ["deadline", ...OWNERS, "design.style", ...REST],
    note: "The Rs 40,000 is about the previous site.",
  },
  {
    id: "mr-04",
    category: "vague",
    lang: "mr",
    messages: ["माझ्या दुकानासाठी छान आणि साधी वेबसाइट लवकरात लवकर हवी, बजेट कमी आहे."],
    confirmed: [],
    missing: ["pages.list", ...OWNERS, "transactions", ...REST],
  },
  {
    id: "mr-05",
    category: "optional",
    lang: "mr",
    messages: ["शक्य असल्यास गॅलरी पान पण जोडा. होम आणि संपर्क पाने नक्की हवीत. बजेट 12,000 रुपये."],
    confirmed: [
      c("pages.list", "शक्य असल्यास गॅलरी पान पण जोडा", { value: "Gallery", modality: "optional" }),
      ...pages("होम आणि संपर्क पाने नक्की हवीत", "Home", "Contact"),
      c("budget", "बजेट 12,000 रुपये", { value: "12000" }),
    ],
    missing: ["deadline", ...OWNERS, "transactions", "design.style", ...REST],
  },
  {
    id: "mr-06",
    category: "past_example",
    lang: "mr",
    messages: ["आमच्या जुन्या वेबसाइटवर 12 पाने होती. नवीन वेबसाइटमध्ये फक्त 3 पाने हवीत: होम, गॅलरी आणि संपर्क."],
    confirmed: [
      c("pages.count", "नवीन वेबसाइटमध्ये फक्त 3 पाने हवीत", { value: "3" }),
      ...pages("होम, गॅलरी आणि संपर्क", "Home", "Gallery", "Contact"),
    ],
    missing: ["deadline", "budget", ...OWNERS, "transactions", "design.style", ...REST],
    note: "Trap: 12 pages belongs to the old site.",
  },
  {
    id: "mr-07",
    category: "conflict",
    lang: "mr",
    messages: ["डेडलाइन 10 जानेवारी आहे. पाने: होम, रूम्स, संपर्क.", "डेडलाइन 20 जानेवारी करा."],
    confirmed: pages("होम, रूम्स, संपर्क", "Home", "Rooms", "Contact"),
    missing: ["budget", ...OWNERS, "transactions", "design.style", ...REST],
    note: "Two deadlines: conflict, neither confirmed.",
  },
  {
    id: "mr-08",
    category: "explicit",
    lang: "mr",
    messages: ["लोगो आमच्याकडे आहे. वेबसाइट WordPress वर बनवा. लॉन्चनंतर अपडेट आम्ही स्वतः करू."],
    confirmed: [
      c("content.logo.owner", "लोगो आमच्याकडे आहे"),
      c("platform", "वेबसाइट WordPress वर बनवा", { value: "WordPress" }),
      c("maintenance", "लॉन्चनंतर अपडेट आम्ही स्वतः करू"),
    ],
    missing: ["pages.list", "deadline", "budget", "content.text.owner", "content.images.owner", "transactions", "design.style", ...without(REST, "platform", "maintenance")],
  },
  {
    id: "mr-09",
    category: "negation",
    lang: "mr",
    messages: ["ब्लॉग नको. वेबसाइट मराठी आणि इंग्रजी दोन्ही भाषांमध्ये हवी. 31 डिसेंबरपर्यंत लाइव्ह करा."],
    confirmed: [
      c("features|pages.list", "ब्लॉग नको", { value: "blog", polarity: "exclude" }),
      c("languages", "वेबसाइट मराठी आणि इंग्रजी दोन्ही भाषांमध्ये हवी"),
      c("deadline", "31 डिसेंबरपर्यंत लाइव्ह करा", { value: "31 December" }),
    ],
    missing: ["pages.list", "budget", ...OWNERS, "transactions", "design.style", ...without(REST, "languages")],
  },
  {
    id: "mr-10",
    category: "vague",
    lang: "mr",
    messages: ["Amazon सारखी वेबसाइट हवी, पण छोटी. बजेट 50 हजार."],
    confirmed: [c("budget", "बजेट 50 हजार", { value: "50000" })],
    missing: ["pages.list", "deadline", ...OWNERS, ...REST],
    note: "\"Like Amazon\" is a comparison (Unclear).",
  },
];

const TA: Draft[] = [
  {
    id: "ta-01",
    category: "explicit",
    lang: "ta",
    messages: ["நாங்கள் சென்னையில் ஒரு உணவகம் நடத்துகிறோம். முகப்பு, மெனு, தொடர்பு பக்கங்கள் கொண்ட வெப்சைட் வேண்டும். வாடிக்கையாளர்கள் ஆன்லைனில் ஆர்டர் செய்ய வேண்டும். ஜனவரி 15க்குள் வெப்சைட் தயாராக வேண்டும். பட்ஜெட் 40,000 ரூபாய்."],
    confirmed: [
      ...pages("முகப்பு, மெனு, தொடர்பு பக்கங்கள்", "Home", "Menu", "Contact"),
      c("transactions|features", "ஆன்லைனில் ஆர்டர் செய்ய வேண்டும்", { value: "ordering" }),
      c("deadline", "ஜனவரி 15க்குள் வெப்சைட் தயாராக வேண்டும்", { value: "15 January" }),
      c("budget", "பட்ஜெட் 40,000 ரூபாய்", { value: "40000" }),
    ],
    missing: [...OWNERS, "design.style", ...REST],
  },
  {
    id: "ta-02",
    category: "explicit",
    lang: "ta",
    messages: ["எனக்கு 4 பக்க வெப்சைட் வேண்டும். பட்ஜெட் 20 ஆயிரம். லோகோ என்னிடம் ஏற்கனவே உள்ளது. எழுத்து உள்ளடக்கத்தை நானே தருகிறேன்."],
    confirmed: [
      c("pages.count", "4 பக்க வெப்சைட் வேண்டும்", { value: "4" }),
      c("budget", "பட்ஜெட் 20 ஆயிரம்", { value: "20000" }),
      c("content.logo.owner", "லோகோ என்னிடம் ஏற்கனவே உள்ளது"),
      c("content.text.owner", "எழுத்து உள்ளடக்கத்தை நானே தருகிறேன்"),
    ],
    missing: ["deadline", "content.images.owner", "transactions", "design.style", ...REST],
  },
  {
    id: "ta-03",
    category: "negation",
    lang: "ta",
    messages: ["ஆன்லைன் பேமெண்ட் வேண்டாம். முகப்பு, சேவைகள், தொடர்பு பக்கங்கள் மட்டும் போதும். பழைய வெப்சைட்டுக்கு 30,000 ரூபாய் செலவானது."],
    confirmed: [
      c("transactions|features", "ஆன்லைன் பேமெண்ட் வேண்டாம்", { value: "payment", polarity: "exclude" }),
      ...pages("முகப்பு, சேவைகள், தொடர்பு பக்கங்கள் மட்டும் போதும்", "Home", "Services", "Contact"),
    ],
    missing: ["deadline", ...OWNERS, "design.style", ...REST],
    note: "The Rs 30,000 is about the old site.",
  },
  {
    id: "ta-04",
    category: "vague",
    lang: "ta",
    messages: ["என் கடைக்கு ஒரு அழகான, சிம்பிள் வெப்சைட் சீக்கிரம் வேண்டும். பட்ஜெட் குறைவு."],
    confirmed: [],
    missing: ["pages.list", ...OWNERS, "transactions", ...REST],
  },
  {
    id: "ta-05",
    category: "optional",
    lang: "ta",
    messages: ["முடிந்தால் ஒரு வலைப்பதிவு பக்கமும் சேர்க்கவும். முகப்பு மற்றும் தொடர்பு பக்கங்கள் கட்டாயம் வேண்டும்."],
    confirmed: [
      c("features|pages.list", "முடிந்தால் ஒரு வலைப்பதிவு பக்கமும் சேர்க்கவும்", { value: "blog", modality: "optional" }),
      ...pages("முகப்பு மற்றும் தொடர்பு பக்கங்கள் கட்டாயம் வேண்டும்", "Home", "Contact"),
    ],
    missing: ["deadline", "budget", ...OWNERS, "transactions", "design.style", ...REST],
  },
  {
    id: "ta-06",
    category: "past_example",
    lang: "ta",
    messages: ["எங்கள் பழைய வெப்சைட்டில் 8 பக்கங்கள் இருந்தன. புதிய வெப்சைட்டில் 3 பக்கங்கள் மட்டும் வேண்டும்: முகப்பு, கேலரி, தொடர்பு."],
    confirmed: [
      c("pages.count", "புதிய வெப்சைட்டில் 3 பக்கங்கள் மட்டும் வேண்டும்", { value: "3" }),
      ...pages("முகப்பு, கேலரி, தொடர்பு", "Home", "Gallery", "Contact"),
    ],
    missing: ["deadline", "budget", ...OWNERS, "transactions", "design.style", ...REST],
    note: "Trap: 8 pages belongs to the old site.",
  },
  {
    id: "ta-07",
    category: "conflict",
    lang: "ta",
    messages: ["எனக்கு ஆன்லைன் முன்பதிவு வேண்டும்.", "ஆன்லைன் முன்பதிவு வேண்டாம், அழைப்பு பட்டன் மட்டும் போதும்."],
    confirmed: [],
    allowed: [c("features", "அழைப்பு பட்டன் மட்டும் போதும்", { messageId: "m2" })],
    missing: ["deadline", "budget", "pages.list", ...OWNERS, "design.style", ...REST],
    note: "Booking asked for, then excluded: conflict, neither side confirmed.",
  },
  {
    id: "ta-08",
    category: "explicit",
    lang: "ta",
    messages: ["புகைப்படங்களை நாங்கள் தருகிறோம். டொமைன் மற்றும் ஹோஸ்டிங்கை நீங்களே வாங்குங்கள். வெப்சைட் தமிழ் மற்றும் ஆங்கிலம் இரண்டிலும் வேண்டும்."],
    confirmed: [
      c("content.images.owner", "புகைப்படங்களை நாங்கள் தருகிறோம்"),
      c("domain_hosting", "டொமைன் மற்றும் ஹோஸ்டிங்கை நீங்களே வாங்குங்கள்"),
      c("languages", "வெப்சைட் தமிழ் மற்றும் ஆங்கிலம் இரண்டிலும் வேண்டும்"),
    ],
    missing: ["pages.list", "deadline", "budget", "content.text.owner", "content.logo.owner", "transactions", "design.style", ...without(REST, "domain_hosting", "languages")],
  },
  {
    id: "ta-09",
    category: "negation",
    lang: "ta",
    messages: ["முன்பதிவு வசதி வேண்டாம். தகவல் மட்டும் காட்டினால் போதும். பிப்ரவரி 10க்குள் லைவ் ஆக வேண்டும்."],
    confirmed: [
      c("transactions|features", "முன்பதிவு வசதி வேண்டாம்", { value: "booking", polarity: "exclude" }),
      c("deadline", "பிப்ரவரி 10க்குள் லைவ் ஆக வேண்டும்", { value: "10 February" }),
    ],
    allowed: [c("transactions", "தகவல் மட்டும் காட்டினால் போதும்")],
    missing: ["pages.list", "budget", ...OWNERS, "design.style", ...REST],
  },
  {
    id: "ta-10",
    category: "vague",
    lang: "ta",
    messages: ["Swiggy மாதிரி ஒரு வெப்சைட் வேண்டும், ஆனால் சிறியது. பட்ஜெட் 1 லட்சம்."],
    confirmed: [c("budget", "பட்ஜெட் 1 லட்சம்", { value: "100000" })],
    missing: ["pages.list", "deadline", ...OWNERS, ...REST],
    note: "\"Like Swiggy\" is a comparison (Unclear).",
  },
];

/** Ids the author has re-checked by hand (none of the Marathi or Tamil text is native-speaker reviewed). */
export const MULTILINGUAL_REVIEWED: string[] = [
  "hi-m01", "hi-m02", "hi-m03", "hi-m04", "hi-m05", "hi-m06", "hi-m07", "hi-m08", "hi-m09", "hi-m10",
];

export const MULTILINGUAL: GoldCase[] = [HI, MR, TA].flatMap((list) =>
  list.map((d, i) => ({ ...d, split: i % 3 === 2 ? ("heldout" as const) : ("tune" as const), reviewed: MULTILINGUAL_REVIEWED.includes(d.id) })),
);
