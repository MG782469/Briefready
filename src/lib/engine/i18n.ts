/**
 * Improvement 2: client questions in the client's own language and script
 * (English, Hinglish in Latin script, Hindi, Marathi, Tamil).
 *
 * The brief stays in English for the freelancer; every brief line keeps the client's
 * original-language quote as its receipt. Only the questions that go back to the client
 * are written in Hindi, Marathi or Tamil.
 *
 * The translations below are fixed text, not generated at run time: the same question
 * always reads the same way and nothing is sent to an AI to translate it. They were
 * drafted with an AI coding assistant and are disclosed as such in the README.
 */

export type ClientLang = "en" | "hinglish" | "hi" | "mr" | "ta";
/** Languages a question list can be sent in. */
export type QLang = "en" | "hinglish" | "hi" | "mr" | "ta";
export const QLANGS: QLang[] = ["en", "hinglish", "hi", "mr", "ta"];
export const QLANG_NAME: Record<QLang, string> = { en: "English", hinglish: "Hinglish", hi: "हिन्दी", mr: "मराठी", ta: "தமிழ்" };
export const CLIENT_LANG_NAME: Record<ClientLang, string> = { en: "English", hinglish: "Hinglish", hi: "Hindi", mr: "Marathi", ta: "Tamil" };

export interface Localized {
  text: string;
  options: string[];
}
export type Translations = Partial<Record<Exclude<QLang, "en">, Localized>>;

// ---------------------------------------------------------------------------------------------
// Language detection
// ---------------------------------------------------------------------------------------------

const count = (re: RegExp, s: string) => s.match(re)?.length ?? 0;
const words = (list: string[]) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${list.join("|")})(?![\\p{L}\\p{M}])`, "gu");
const MR = words(["आहे", "आहेत", "आहोत", "हवी", "हवे", "हवा", "हवेत", "पाहिजे", "नको", "आणि", "आम्हाला", "मला", "माझ्या", "आमच्या", "आमची", "आमचा", "साठी", "करा", "पण", "नाही", "झाले", "किंवा", "फक्त", "सुद्धा"]);
const HI = words(["है", "हैं", "चाहिए", "और", "नहीं", "मुझे", "हमें", "हमारी", "हमारा", "मेरी", "मेरा", "के", "में", "की", "का", "को", "भी", "या", "सिर्फ़", "सिर्फ", "लिए"]);
const HINGLISH = /(?<![a-z])(hai|hain|chahiye|chahie|nahi|nahin|mujhe|humein|hume|karna|karo|kar do|toh|bhi|aur|wala|wali|bana|banana|kitna|accha|acha|sirf|jaldi|matlab|lekin)(?![a-z])/gi;

/** The language a client writes in, from their messages (script first, then marker words). */
export function detectLanguage(texts: string[]): ClientLang {
  const s = texts.join("\n");
  const tamil = count(/[஀-௿]/g, s);
  const deva = count(/[ऀ-ॿ]/g, s);
  const latin = count(/[A-Za-z]/g, s);
  const total = tamil + deva + latin;
  if (!total) return "en";
  if (tamil >= 5 && tamil / total >= 0.3) return "ta";
  if (deva >= 5 && deva / total >= 0.3) return count(MR, s) > count(HI, s) ? "mr" : "hi";
  return count(HINGLISH, s) >= 2 ? "hinglish" : "en";
}

/** The language the question list starts in: the client's own (Hinglish in, Hinglish out). */
export function defaultQLang(lang: ClientLang | undefined): QLang {
  return lang ?? "en";
}

// ---------------------------------------------------------------------------------------------
// Fixed translations of every decision question (same keys as schema.ts)
// ---------------------------------------------------------------------------------------------

type Row = Record<Exclude<QLang, "en">, [string, string[]]>;

/** Romanised Hindi, the way most clients write on WhatsApp ("Hinglish in, Hinglish out"). */
const HINGLISH_Q: Record<string, [string, string[]]> = {
  goal: ["Website se aapke business ka sabse zaroori kaam kya hona chahiye?", ["Jaankari dikhana", "Enquiry / call paana", "Saaman bechna ya order lena", "Booking lena"]],
  "pages.list": ["Aapko kaun-kaun se pages chahiye?", ["Home", "About", "Services / Menu", "Gallery", "Contact", "Aur koi"]],
  features: ["Kaun se features zaroor hone chahiye?", ["Contact form", "WhatsApp button", "Map", "Reviews", "Login", "Aur koi"]],
  deadline: ["Website kis date tak live honi chahiye, aur kya woh date pakki hai?", ["Ek hafte mein", "2-4 hafte", "Fixed date: __", "Koi jaldi nahi"]],
  budget: ["Aapke liye kaunsa budget range theek hai?", ["₹5k se kam", "₹5k-15k", "₹15k-40k", "₹40k+"]],
  "content.text.owner": ["Website ka text kaun dega?", ["Aap", "Main (alag charge)", "Dono milke"]],
  "content.images.owner": ["Photos / images kaun dega?", ["Aap", "Main (stock / shoot, alag charge)", "Dono milke"]],
  "content.logo.owner": ["Kya aapke paas pehle se logo hai, ya main bana doon?", ["Mere paas hai", "Bana dijiye (alag charge)"]],
  definition_of_done: ["Project kab poora maana jayega?", ["Aapke final approval ke baad", "Tay rounds ke changes ke baad", "Live hone par"]],
  transactions: ["Kya site sirf jaankari dikhayegi, ya customers online order, payment ya booking bhi karenge? (jo lagu ho, sab chuniye)", ["Sirf jaankari", "Online order", "Online payment", "Booking", "Pakka nahi"]],
  "design.style": ["Please 2-3 websites ya Instagram pages bhejiye jinka look aapko pasand hai.", []],
  audience: ["Website pe zyada tar kaun aayega? (local customers, tourists, businesses...)", ["Local customers", "Businesses", "Students", "Aur koi"]],
  revisions: ["Price mein changes ke kitne rounds shamil hone chahiye?", ["1", "2", "3"]],
  domain_hosting: ["Kya aapke paas pehle se domain aur hosting hai, ya main aapke liye khareed doon?", ["Mere paas hai", "Aap khareed dijiye", "Pata nahi"]],
  platform: ["Platform (WordPress, Shopify, custom code) ki koi pasand hai, ya main chunoon?", ["Aap chuniye", "WordPress", "Shopify", "Custom"]],
  languages: ["Website kin languages mein honi chahiye?", ["English", "Hindi", "Dono", "Aur koi"]],
  maintenance: ["Launch ke baad site kaun update karega — aap, ya main maintenance plan doon?", ["Hum khud karenge", "Maintenance plan"]],
  "ordering.catalogue": ["Lagbhag kitne products / menu items online bikenge?", ["20 se kam", "20-100", "100+"]],
  "ordering.delivery": ["Orders ki delivery hogi, customer khud lene aayenge, ya dono?", ["Delivery", "Khud lene aayenge", "Dono"]],
  "ordering.notifications": ["Naye order ki jaankari aapko kaise mile?", ["WhatsApp", "Email", "SMS"]],
  "ordering.invoices": ["Kya customers ko GST bill chahiye?", ["Haan", "Nahi"]],
  "payment.provider": ["Kya aapke paas payment gateway account (Razorpay, PhonePe, Stripe...) hai, ya main set kar doon?", ["Mere paas hai", "Set kar dijiye"]],
  "payment.refunds": ["Kya refund online hone chahiye?", ["Haan", "Nahi, manually"]],
  "booking.calendar": ["Aap abhi apna schedule kahan rakhte hain (Google Calendar, register, app)?", ["Google Calendar", "Kaagaz / register", "Koi aur app"]],
  "booking.cancellation": ["Kya customers online booking cancel ya change kar sakte hain, aur kab tak?", ["Haan, 24 ghante pehle tak", "Online cancel nahi"]],
  "booking.reminders": ["Kya customers ko booking se pehle reminder milna chahiye?", ["WhatsApp", "Email", "Nahi"]],
  "booking.resources": ["Booking kisi khaas staff, room ya class ke liye hogi?", ["Staff", "Rooms", "Classes", "Sirf time slots"]],
  "blog.writer": ["Blog posts kaun likhega?", ["Aap", "Main (alag charge)"]],
  "blog.frequency": ["Nayi posts kitni baar daali jayengi?", ["Har hafte", "Har mahine", "Kabhi-kabhi"]],
  "blog.categories": ["Blog kin topics / categories pe hoga?", []],
  "blog.cms_training": ["Kya aap khud post daalne ke liye chhoti training chahte hain?", ["Haan", "Nahi"]],
  "multilingual.translator": ["Content ka doosri language(s) mein translation kaun karega?", ["Aap", "Main (alag charge)"]],
  "multilingual.switcher": ["Kya har page pe language badalne ka option hona chahiye?", ["Haan", "Nahi"]],
};

const ROWS: Record<string, Omit<Row, "hinglish">> = {
  goal: {
    hi: ["वेबसाइट से आपके बिज़नेस का सबसे ज़रूरी काम क्या होना चाहिए?", ["जानकारी दिखाना", "पूछताछ / कॉल पाना", "सामान बेचना या ऑर्डर लेना", "बुकिंग लेना"]],
    mr: ["वेबसाइटचे तुमच्या व्यवसायासाठी मुख्य काम काय असावे?", ["माहिती दाखवणे", "चौकशी / कॉल मिळवणे", "विक्री किंवा ऑर्डर घेणे", "बुकिंग घेणे"]],
    ta: ["உங்கள் தொழிலுக்கு வெப்சைட் செய்ய வேண்டிய முக்கிய வேலை என்ன?", ["தகவல் காட்டுவது", "விசாரணை / அழைப்புகள் பெறுவது", "விற்பனை அல்லது ஆர்டர் எடுப்பது", "முன்பதிவு எடுப்பது"]],
  },
  "pages.list": {
    hi: ["आपको कौन-कौन से पेज चाहिए?", ["होम", "अबाउट", "सर्विसेज़ / मेनू", "गैलरी", "संपर्क", "अन्य"]],
    mr: ["तुम्हाला कोणती पाने (पेज) हवी आहेत?", ["होम", "आमच्याबद्दल", "सेवा / मेनू", "गॅलरी", "संपर्क", "इतर"]],
    ta: ["உங்களுக்கு எந்த பக்கங்கள் வேண்டும்?", ["முகப்பு", "எங்களைப் பற்றி", "சேவைகள் / மெனு", "கேலரி", "தொடர்பு", "மற்றவை"]],
  },
  features: {
    hi: ["कौन से फ़ीचर ज़रूर होने चाहिए?", ["संपर्क फ़ॉर्म", "WhatsApp बटन", "मैप", "रिव्यू", "लॉगिन", "अन्य"]],
    mr: ["कोणती फीचर्स नक्की हवी आहेत?", ["संपर्क फॉर्म", "WhatsApp बटण", "नकाशा", "रिव्ह्यू", "लॉगिन", "इतर"]],
    ta: ["எந்த வசதிகள் கட்டாயம் வேண்டும்?", ["தொடர்பு படிவம்", "WhatsApp பட்டன்", "வரைபடம்", "விமர்சனங்கள்", "லாகின்", "மற்றவை"]],
  },
  deadline: {
    hi: ["वेबसाइट किस तारीख तक लाइव होनी चाहिए, और क्या वह तारीख पक्की है?", ["एक हफ़्ते में", "2-4 हफ़्ते", "तय तारीख: __", "कोई जल्दी नहीं"]],
    mr: ["वेबसाइट कोणत्या तारखेपर्यंत लाइव्ह व्हायला हवी, आणि ती तारीख नक्की आहे का?", ["एका आठवड्यात", "2-4 आठवडे", "ठराविक तारीख: __", "घाई नाही"]],
    ta: ["வெப்சைட் எந்த தேதிக்குள் லைவ் ஆக வேண்டும்? அந்த தேதி உறுதியானதா?", ["ஒரு வாரத்தில்", "2-4 வாரங்கள்", "குறிப்பிட்ட தேதி: __", "அவசரம் இல்லை"]],
  },
  budget: {
    hi: ["आपके लिए कौन-सी बजट रेंज ठीक है?", ["₹5k से कम", "₹5k-15k", "₹15k-40k", "₹40k+"]],
    mr: ["तुमच्यासाठी कोणती बजेट रेंज योग्य आहे?", ["₹5k पेक्षा कमी", "₹5k-15k", "₹15k-40k", "₹40k+"]],
    ta: ["உங்களுக்கு எந்த பட்ஜெட் வரம்பு சரியாக இருக்கும்?", ["₹5k-க்கு கீழ்", "₹5k-15k", "₹15k-40k", "₹40k+"]],
  },
  "content.text.owner": {
    hi: ["वेबसाइट का टेक्स्ट कौन देगा?", ["आप", "मैं (अलग चार्ज)", "दोनों मिलकर"]],
    mr: ["वेबसाइटचा मजकूर कोण देणार?", ["तुम्ही", "मी (वेगळा खर्च)", "दोघे मिळून"]],
    ta: ["வெப்சைட்டுக்கான எழுத்து உள்ளடக்கத்தை யார் தருவார்கள்?", ["நீங்கள்", "நான் (கூடுதல் கட்டணம்)", "இருவரும்"]],
  },
  "content.images.owner": {
    hi: ["फ़ोटो / इमेज कौन देगा?", ["आप", "मैं (स्टॉक / शूट, अलग चार्ज)", "दोनों मिलकर"]],
    mr: ["फोटो / इमेज कोण देणार?", ["तुम्ही", "मी (स्टॉक / शूट, वेगळा खर्च)", "दोघे मिळून"]],
    ta: ["புகைப்படங்களை யார் தருவார்கள்?", ["நீங்கள்", "நான் (ஸ்டாக் / ஷூட், கூடுதல் கட்டணம்)", "இருவரும்"]],
  },
  "content.logo.owner": {
    hi: ["क्या आपके पास पहले से लोगो है, या मैं बनाऊँ?", ["मेरे पास है", "बना दीजिए (अलग चार्ज)"]],
    mr: ["तुमच्याकडे आधीच लोगो आहे का, की मी बनवू?", ["माझ्याकडे आहे", "बनवा (वेगळा खर्च)"]],
    ta: ["உங்களிடம் ஏற்கனவே லோகோ உள்ளதா, அல்லது நான் வடிவமைக்கட்டுமா?", ["என்னிடம் உள்ளது", "வடிவமையுங்கள் (கூடுதல் கட்டணம்)"]],
  },
  definition_of_done: {
    hi: ["प्रोजेक्ट को कब पूरा माना जाएगा?", ["आपकी फ़ाइनल मंज़ूरी के बाद", "तय राउंड के बदलावों के बाद", "लाइव होने पर"]],
    mr: ["प्रोजेक्ट पूर्ण झाला असे कधी मानायचे?", ["तुमच्या अंतिम मंजुरीनंतर", "ठरलेल्या बदलांच्या फेऱ्यांनंतर", "लाइव्ह झाल्यावर"]],
    ta: ["திட்டம் எப்போது முடிந்ததாகக் கருதப்படும்?", ["உங்கள் இறுதி ஒப்புதலுக்குப் பிறகு", "குறிப்பிட்ட திருத்தச் சுற்றுகளுக்குப் பிறகு", "லைவ் ஆனதும்"]],
  },
  transactions: {
    hi: ["क्या साइट सिर्फ़ जानकारी दिखाएगी, या ग्राहक ऑनलाइन ऑर्डर, पेमेंट या बुकिंग भी करेंगे? (जो लागू हो, सब चुनें)", ["सिर्फ़ जानकारी", "ऑनलाइन ऑर्डर", "ऑनलाइन पेमेंट", "बुकिंग", "पक्का नहीं"]],
    mr: ["साइट फक्त माहिती दाखवेल, की ग्राहक ऑनलाइन ऑर्डर, पेमेंट किंवा बुकिंगही करतील? (लागू असलेले सर्व निवडा)", ["फक्त माहिती", "ऑनलाइन ऑर्डर", "ऑनलाइन पेमेंट", "बुकिंग", "खात्री नाही"]],
    ta: ["வெப்சைட் தகவல் மட்டும் காட்டுமா, அல்லது வாடிக்கையாளர்கள் ஆன்லைனில் ஆர்டர், பேமெண்ட் அல்லது முன்பதிவு செய்வார்களா? (பொருந்தும் அனைத்தையும் தேர்வு செய்யவும்)", ["தகவல் மட்டும்", "ஆன்லைன் ஆர்டர்", "ஆன்லைன் பேமெண்ட்", "முன்பதிவு", "தெரியவில்லை"]],
  },
  "design.style": {
    hi: ["कृपया 2-3 वेबसाइट या Instagram पेज भेजें जिनका लुक आपको पसंद है।", []],
    mr: ["कृपया तुम्हाला आवडणाऱ्या 2-3 वेबसाइट किंवा Instagram पेज पाठवा.", []],
    ta: ["உங்களுக்குப் பிடித்த தோற்றம் கொண்ட 2-3 வெப்சைட் அல்லது Instagram பக்கங்களை அனுப்புங்கள்.", []],
  },
  audience: {
    hi: ["वेबसाइट पर ज़्यादातर कौन आएगा? (स्थानीय ग्राहक, पर्यटक, बिज़नेस...)", ["स्थानीय ग्राहक", "बिज़नेस", "छात्र", "अन्य"]],
    mr: ["वेबसाइटला मुख्यतः कोण भेट देईल? (स्थानिक ग्राहक, पर्यटक, व्यवसाय...)", ["स्थानिक ग्राहक", "व्यवसाय", "विद्यार्थी", "इतर"]],
    ta: ["வெப்சைட்டை முக்கியமாக யார் பார்ப்பார்கள்? (உள்ளூர் வாடிக்கையாளர்கள், சுற்றுலாப் பயணிகள், நிறுவனங்கள்...)", ["உள்ளூர் வாடிக்கையாளர்கள்", "நிறுவனங்கள்", "மாணவர்கள்", "மற்றவை"]],
  },
  revisions: {
    hi: ["कीमत में बदलावों के कितने राउंड शामिल होने चाहिए?", ["1", "2", "3"]],
    mr: ["किमतीत बदलांच्या किती फेऱ्या धराव्यात?", ["1", "2", "3"]],
    ta: ["விலையில் எத்தனை சுற்று திருத்தங்கள் சேர்க்கப்பட வேண்டும்?", ["1", "2", "3"]],
  },
  domain_hosting: {
    hi: ["क्या आपके पास पहले से डोमेन और होस्टिंग है, या मैं आपके लिए ख़रीद दूँ?", ["मेरे पास है", "आप ख़रीद दीजिए", "पता नहीं"]],
    mr: ["तुमच्याकडे आधीच डोमेन आणि होस्टिंग आहे का, की मी तुमच्यासाठी घेऊ?", ["माझ्याकडे आहे", "तुम्ही घ्या", "माहीत नाही"]],
    ta: ["உங்களிடம் ஏற்கனவே டொமைன் மற்றும் ஹோஸ்டிங் உள்ளதா, அல்லது நான் வாங்கித் தரட்டுமா?", ["என்னிடம் உள்ளது", "நீங்கள் வாங்குங்கள்", "தெரியவில்லை"]],
  },
  platform: {
    hi: ["प्लेटफ़ॉर्म (WordPress, Shopify, कस्टम कोड) की कोई पसंद है, या मैं चुनूँ?", ["आप चुनिए", "WordPress", "Shopify", "कस्टम"]],
    mr: ["प्लॅटफॉर्मबाबत (WordPress, Shopify, कस्टम कोड) काही पसंती आहे का, की मी निवडू?", ["तुम्ही निवडा", "WordPress", "Shopify", "कस्टम"]],
    ta: ["தளம் பற்றி (WordPress, Shopify, கஸ்டம் கோட்) ஏதாவது விருப்பம் உள்ளதா, அல்லது நான் தேர்வு செய்யட்டுமா?", ["நீங்கள் தேர்வு செய்யுங்கள்", "WordPress", "Shopify", "கஸ்டம்"]],
  },
  languages: {
    hi: ["वेबसाइट किन भाषाओं में होनी चाहिए?", ["अंग्रेज़ी", "हिंदी", "दोनों", "अन्य"]],
    mr: ["वेबसाइट कोणत्या भाषांमध्ये असावी?", ["इंग्रजी", "मराठी", "दोन्ही", "इतर"]],
    ta: ["வெப்சைட் எந்த மொழிகளில் இருக்க வேண்டும்?", ["ஆங்கிலம்", "தமிழ்", "இரண்டும்", "மற்றவை"]],
  },
  maintenance: {
    hi: ["लॉन्च के बाद साइट कौन अपडेट करेगा — आप, या मैं मेंटेनेंस प्लान दूँ?", ["हम खुद करेंगे", "मेंटेनेंस प्लान"]],
    mr: ["लॉन्चनंतर साइट कोण अपडेट करणार — तुम्ही, की मी मेंटेनन्स प्लान देऊ?", ["आम्ही स्वतः करू", "मेंटेनन्स प्लान"]],
    ta: ["லான்ச் ஆன பிறகு வெப்சைட்டை யார் புதுப்பிப்பார்கள் — நீங்களா, அல்லது நான் பராமரிப்புத் திட்டம் தரட்டுமா?", ["நாங்களே செய்வோம்", "பராமரிப்புத் திட்டம்"]],
  },
  "ordering.catalogue": {
    hi: ["लगभग कितने प्रोडक्ट / मेनू आइटम ऑनलाइन बिकेंगे?", ["20 से कम", "20-100", "100+"]],
    mr: ["साधारण किती प्रॉडक्ट / मेनू आयटम ऑनलाइन विकले जातील?", ["20 पेक्षा कमी", "20-100", "100+"]],
    ta: ["ஏறக்குறைய எத்தனை பொருட்கள் / மெனு உருப்படிகள் ஆன்லைனில் விற்கப்படும்?", ["20-க்கு கீழ்", "20-100", "100+"]],
  },
  "ordering.delivery": {
    hi: ["ऑर्डर की डिलीवरी होगी, ग्राहक खुद लेने आएँगे, या दोनों?", ["डिलीवरी", "खुद लेने आएँगे", "दोनों"]],
    mr: ["ऑर्डरची डिलिव्हरी होईल, ग्राहक स्वतः घेऊन जातील, की दोन्ही?", ["डिलिव्हरी", "स्वतः घेऊन जातील", "दोन्ही"]],
    ta: ["ஆர்டர்கள் டெலிவரி செய்யப்படுமா, வாடிக்கையாளர்கள் நேரில் வாங்குவார்களா, அல்லது இரண்டுமா?", ["டெலிவரி", "நேரில் வாங்குதல்", "இரண்டும்"]],
  },
  "ordering.notifications": {
    hi: ["नए ऑर्डर की जानकारी आपको कैसे मिले?", ["WhatsApp", "ईमेल", "SMS"]],
    mr: ["नवीन ऑर्डरची माहिती तुम्हाला कशी मिळावी?", ["WhatsApp", "ईमेल", "SMS"]],
    ta: ["புதிய ஆர்டர்கள் பற்றி உங்களுக்கு எப்படித் தெரிவிக்க வேண்டும்?", ["WhatsApp", "மின்னஞ்சல்", "SMS"]],
  },
  "ordering.invoices": {
    hi: ["क्या ग्राहकों को GST बिल चाहिए?", ["हाँ", "नहीं"]],
    mr: ["ग्राहकांना GST बिल हवे आहे का?", ["हो", "नाही"]],
    ta: ["வாடிக்கையாளர்களுக்கு GST பில் வேண்டுமா?", ["ஆம்", "இல்லை"]],
  },
  "payment.provider": {
    hi: ["क्या आपके पास पेमेंट गेटवे अकाउंट (Razorpay, PhonePe, Stripe...) है, या मैं सेट कर दूँ?", ["मेरे पास है", "सेट कर दीजिए"]],
    mr: ["तुमच्याकडे पेमेंट गेटवे अकाउंट (Razorpay, PhonePe, Stripe...) आहे का, की मी सेट करून देऊ?", ["माझ्याकडे आहे", "सेट करून द्या"]],
    ta: ["உங்களிடம் பேமெண்ட் கேட்வே கணக்கு (Razorpay, PhonePe, Stripe...) உள்ளதா, அல்லது நான் அமைத்துத் தரட்டுமா?", ["என்னிடம் உள்ளது", "அமைத்துத் தாருங்கள்"]],
  },
  "payment.refunds": {
    hi: ["क्या रिफ़ंड ऑनलाइन होने चाहिए?", ["हाँ", "नहीं, मैन्युअली"]],
    mr: ["रिफंड ऑनलाइन व्हावेत का?", ["हो", "नाही, स्वतः करू"]],
    ta: ["பணத்தைத் திருப்பித் தருவது ஆன்லைனில் நடக்க வேண்டுமா?", ["ஆம்", "இல்லை, நேரடியாக"]],
  },
  "booking.calendar": {
    hi: ["आप अभी अपना शेड्यूल कहाँ रखते हैं (Google Calendar, रजिस्टर, ऐप)?", ["Google Calendar", "कागज़ / रजिस्टर", "कोई और ऐप"]],
    mr: ["तुम्ही सध्या तुमचे वेळापत्रक कुठे ठेवता (Google Calendar, रजिस्टर, ॲप)?", ["Google Calendar", "कागद / रजिस्टर", "दुसरे ॲप"]],
    ta: ["இப்போது உங்கள் அட்டவணையை எங்கே வைத்திருக்கிறீர்கள் (Google Calendar, பதிவேடு, ஆப்)?", ["Google Calendar", "காகிதம் / பதிவேடு", "வேறு ஆப்"]],
  },
  "booking.cancellation": {
    hi: ["क्या ग्राहक ऑनलाइन बुकिंग कैंसल या बदल सकते हैं, और कब तक?", ["हाँ, 24 घंटे पहले तक", "ऑनलाइन कैंसल नहीं"]],
    mr: ["ग्राहक ऑनलाइन बुकिंग रद्द किंवा बदलू शकतात का, आणि कधीपर्यंत?", ["हो, 24 तास आधीपर्यंत", "ऑनलाइन रद्द नाही"]],
    ta: ["வாடிக்கையாளர்கள் ஆன்லைனில் முன்பதிவை ரத்து செய்யவோ மாற்றவோ முடியுமா, எப்போது வரை?", ["ஆம், 24 மணி நேரம் முன்பு வரை", "ஆன்லைன் ரத்து இல்லை"]],
  },
  "booking.reminders": {
    hi: ["क्या ग्राहकों को बुकिंग से पहले रिमाइंडर मिलना चाहिए?", ["WhatsApp", "ईमेल", "नहीं"]],
    mr: ["ग्राहकांना बुकिंगपूर्वी रिमाइंडर मिळावा का?", ["WhatsApp", "ईमेल", "नको"]],
    ta: ["முன்பதிவுக்கு முன் வாடிக்கையாளர்களுக்கு நினைவூட்டல் அனுப்ப வேண்டுமா?", ["WhatsApp", "மின்னஞ்சல்", "வேண்டாம்"]],
  },
  "booking.resources": {
    hi: ["बुकिंग किसी ख़ास स्टाफ़, कमरे या क्लास के लिए होगी?", ["स्टाफ़", "कमरे", "क्लास", "सिर्फ़ टाइम स्लॉट"]],
    mr: ["बुकिंग विशिष्ट स्टाफ, खोल्या किंवा क्लाससाठी असेल का?", ["स्टाफ", "खोल्या", "क्लास", "फक्त टाइम स्लॉट"]],
    ta: ["முன்பதிவுகள் குறிப்பிட்ட ஊழியர், அறைகள் அல்லது வகுப்புகளுக்கா?", ["ஊழியர்", "அறைகள்", "வகுப்புகள்", "நேர இடைவெளிகள் மட்டும்"]],
  },
  "blog.writer": {
    hi: ["ब्लॉग पोस्ट कौन लिखेगा?", ["आप", "मैं (अलग चार्ज)"]],
    mr: ["ब्लॉग पोस्ट कोण लिहिणार?", ["तुम्ही", "मी (वेगळा खर्च)"]],
    ta: ["வலைப்பதிவுக் கட்டுரைகளை யார் எழுதுவார்கள்?", ["நீங்கள்", "நான் (கூடுதல் கட்டணம்)"]],
  },
  "blog.frequency": {
    hi: ["नई पोस्ट कितनी बार डाली जाएँगी?", ["हर हफ़्ते", "हर महीने", "कभी-कभी"]],
    mr: ["नवीन पोस्ट किती वेळा टाकल्या जातील?", ["दर आठवड्याला", "दर महिन्याला", "क्वचित"]],
    ta: ["புதிய பதிவுகள் எவ்வளவு அடிக்கடி வெளியிடப்படும்?", ["வாரம் ஒருமுறை", "மாதம் ஒருமுறை", "அரிதாக"]],
  },
  "blog.categories": {
    hi: ["ब्लॉग किन विषयों / कैटेगरी पर होगा?", []],
    mr: ["ब्लॉग कोणत्या विषयांवर / कॅटेगरीवर असेल?", []],
    ta: ["வலைப்பதிவில் எந்தத் தலைப்புகள் / பிரிவுகள் இருக்கும்?", []],
  },
  "blog.cms_training": {
    hi: ["क्या आप खुद पोस्ट डालने के लिए छोटी ट्रेनिंग चाहते हैं?", ["हाँ", "नहीं"]],
    mr: ["स्वतः पोस्ट टाकण्यासाठी छोटे प्रशिक्षण हवे आहे का?", ["हो", "नाही"]],
    ta: ["நீங்களே பதிவிட ஒரு சிறிய பயிற்சி வேண்டுமா?", ["ஆம்", "வேண்டாம்"]],
  },
  "multilingual.translator": {
    hi: ["कंटेंट का दूसरी भाषा(ओं) में अनुवाद कौन करेगा?", ["आप", "मैं (अलग चार्ज)"]],
    mr: ["मजकुराचे दुसऱ्या भाषेत भाषांतर कोण करणार?", ["तुम्ही", "मी (वेगळा खर्च)"]],
    ta: ["உள்ளடக்கத்தை மற்ற மொழிகளுக்கு யார் மொழிபெயர்ப்பார்கள்?", ["நீங்கள்", "நான் (கூடுதல் கட்டணம்)"]],
  },
  "multilingual.switcher": {
    hi: ["क्या हर पेज पर भाषा बदलने का विकल्प होना चाहिए?", ["हाँ", "नहीं"]],
    mr: ["प्रत्येक पानावर भाषा बदलण्याचा पर्याय असावा का?", ["हो", "नाही"]],
    ta: ["ஒவ்வொரு பக்கத்திலும் மொழியை மாற்றும் வசதி வேண்டுமா?", ["ஆம்", "வேண்டாம்"]],
  },
};

export const QUESTION_TR: Record<string, Row> = Object.fromEntries(Object.entries(ROWS).map(([k, r]) => [k, { ...r, hinglish: HINGLISH_Q[k] }]));

// ---------------------------------------------------------------------------------------------
// Question variants (the client's own words are quoted as written)
// ---------------------------------------------------------------------------------------------

type L = Exclude<QLang, "en">;
const LIST_AND: Record<L, string> = { hinglish: "aur", hi: "और", mr: "आणि", ta: "மற்றும்" };
const joinList = (xs: string[], lang: L) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${LIST_AND[lang]} ${xs[xs.length - 1]}`);

const PAGE_NAME: Record<string, Record<Exclude<L, "hinglish">, string>> = {
  home: { hi: "होम", mr: "होम", ta: "முகப்பு" },
  about: { hi: "अबाउट", mr: "आमच्याबद्दल", ta: "எங்களைப் பற்றி" },
  "about us": { hi: "अबाउट", mr: "आमच्याबद्दल", ta: "எங்களைப் பற்றி" },
  gallery: { hi: "गैलरी", mr: "गॅलरी", ta: "கேலரி" },
  contact: { hi: "संपर्क", mr: "संपर्क", ta: "தொடர்பு" },
  "contact us": { hi: "संपर्क", mr: "संपर्क", ta: "தொடர்பு" },
  menu: { hi: "मेनू", mr: "मेनू", ta: "மெனு" },
  services: { hi: "सर्विसेज़", mr: "सेवा", ta: "சேவைகள்" },
};
const pageName = (p: string, lang: L) => (lang === "hinglish" ? p.trim() : PAGE_NAME[p.trim().toLowerCase()]?.[lang] ?? p.trim());

export type QuestionSpec =
  | { kind: "default"; key: string }
  | { kind: "deadline_vague" | "budget_vague" | "style_vague" | "features_vague"; key: string; term: string }
  | { kind: "deadline_pref"; key: string }
  | { kind: "pages_named"; key: string; pages: string[]; add: string[] }
  | { kind: "conflict"; key: string }
  | { kind: "content"; keys: string[]; parts: ("text" | "photos" | "logo")[] };

const OWNER_OPTS: Record<L, string[]> = {
  hinglish: ["Aap", "Main (alag charge)", "Dono milke"],
  hi: ["आप", "मैं (अलग चार्ज)", "दोनों मिलकर"],
  mr: ["तुम्ही", "मी (वेगळा खर्च)", "दोघे मिळून"],
  ta: ["நீங்கள்", "நான் (கூடுதல் கட்டணம்)", "இருவரும்"],
};
const PART: Record<L, Record<"text" | "photos" | "logo", string>> = {
  hinglish: { text: "Text", photos: "photos", logo: "logo" },
  hi: { text: "टेक्स्ट", photos: "फ़ोटो", logo: "लोगो" },
  mr: { text: "मजकूर", photos: "फोटो", logo: "लोगो" },
  ta: { text: "எழுத்து உள்ளடக்கம்", photos: "புகைப்படங்கள்", logo: "லோகோ" },
};

function one(spec: QuestionSpec, lang: L): Localized | null {
  if (spec.kind === "content") {
    const list = joinList(spec.parts.map((p) => PART[lang][p]), lang);
    const text = { hinglish: `${list} kaun dega?`, hi: `${list} कौन देगा?`, mr: `${list} कोण देणार?`, ta: `${list} யார் தருவார்கள்?` }[lang];
    return { text, options: OWNER_OPTS[lang] };
  }
  const row = QUESTION_TR[spec.key]?.[lang];
  if (!row) return null;
  const [base, options] = row;
  switch (spec.kind) {
    case "default":
      return { text: base, options };
    case "deadline_vague":
      return {
        text: {
          hinglish: `Aapne "${spec.term}" likha tha — website kis date tak live honi chahiye, aur kya woh date pakki hai?`,
          hi: `आपने "${spec.term}" लिखा था — वेबसाइट किस तारीख तक लाइव होनी चाहिए, और क्या वह तारीख पक्की है?`,
          mr: `तुम्ही "${spec.term}" असे लिहिले होते — वेबसाइट कोणत्या तारखेपर्यंत लाइव्ह व्हायला हवी, आणि ती तारीख नक्की आहे का?`,
          ta: `நீங்கள் "${spec.term}" என்று குறிப்பிட்டீர்கள் — வெப்சைட் எந்த தேதிக்குள் லைவ் ஆக வேண்டும்? அந்த தேதி உறுதியானதா?`,
        }[lang],
        options,
      };
    case "deadline_pref":
      return {
        text: {
          hinglish: "Kya yeh time pakki deadline hai ya sirf pasand? Sabse last kaunsi date chalegi?",
          hi: "क्या यह समय पक्की डेडलाइन है या सिर्फ़ पसंद? सबसे आख़िरी कौन-सी तारीख चलेगी?",
          mr: "ही वेळ पक्की डेडलाइन आहे की फक्त पसंती? जास्तीत जास्त कोणती तारीख चालेल?",
          ta: "இந்த நேரம் உறுதியான கெடுவா, அல்லது விருப்பம் மட்டுமா? கடைசியாக எந்த தேதி வரை சரி?",
        }[lang],
        options,
      };
    case "budget_vague":
      return {
        text: {
          hinglish: `Aapne budget ke liye "${spec.term}" likha tha — aapke liye kaunsa range theek hai?`,
          hi: `आपने बजट के लिए "${spec.term}" लिखा था — आपके लिए कौन-सी रेंज ठीक है?`,
          mr: `तुम्ही बजेटबद्दल "${spec.term}" असे लिहिले होते — तुमच्यासाठी कोणती रेंज योग्य आहे?`,
          ta: `பட்ஜெட் பற்றி "${spec.term}" என்று குறிப்பிட்டீர்கள் — எந்த வரம்பு உங்களுக்குச் சரியாக இருக்கும்?`,
        }[lang],
        options,
      };
    case "style_vague":
      return {
        text: {
          hinglish: `"${spec.term}" ke kai matlab ho sakte hain — please 2-3 websites ya Instagram pages bhejiye jinka look aapko pasand hai.`,
          hi: `"${spec.term}" के कई मतलब हो सकते हैं — कृपया 2-3 वेबसाइट या Instagram पेज भेजें जिनका लुक आपको पसंद है।`,
          mr: `"${spec.term}" चे अनेक अर्थ होऊ शकतात — कृपया तुम्हाला आवडणाऱ्या 2-3 वेबसाइट किंवा Instagram पेज पाठवा.`,
          ta: `"${spec.term}" என்பதற்குப் பல அர்த்தங்கள் இருக்கலாம் — உங்களுக்குப் பிடித்த தோற்றம் கொண்ட 2-3 வெப்சைட் அல்லது Instagram பக்கங்களை அனுப்புங்கள்.`,
        }[lang],
        options,
      };
    case "features_vague":
      return {
        text: {
          hinglish: `Aapne "${spec.term}" likha tha — kaun se features zaroor hone chahiye?`,
          hi: `आपने "${spec.term}" लिखा था — कौन से फ़ीचर ज़रूर होने चाहिए?`,
          mr: `तुम्ही "${spec.term}" असे लिहिले होते — कोणती फीचर्स नक्की हवी आहेत?`,
          ta: `நீங்கள் "${spec.term}" என்று குறிப்பிட்டீர்கள் — எந்த வசதிகள் கட்டாயம் வேண்டும்?`,
        }[lang],
        options,
      };
    case "pages_named": {
      const list = joinList(spec.pages.map((p) => pageName(p, lang)), lang);
      const add = spec.add.map((p) => pageName(p, lang));
      return {
        text: { hinglish: `Pages: sirf ${list}, ya aur bhi?`, hi: `पेज: सिर्फ़ ${list}, या और भी?`, mr: `पाने: फक्त ${list}, की आणखी?`, ta: `பக்கங்கள்: ${list} மட்டுமா, அல்லது வேறு ஏதாவது?` }[lang],
        options: {
          hinglish: ["Sirf yahi", ...add.map((p) => `${p} bhi add karein`), "Aur koi"],
          hi: ["सिर्फ़ यही", ...add.map((p) => `${p} भी जोड़ें`), "अन्य"],
          mr: ["फक्त हीच", ...add.map((p) => `${p} पण जोडा`), "इतर"],
          ta: ["இவை மட்டும்", ...add.map((p) => `${p} சேர்க்கவும்`), "மற்றவை"],
        }[lang],
      };
    }
    case "conflict":
      return {
        text: {
          hinglish: `Is baare mein do alag jawab mile hain — kaunsa final hai? ${base}`,
          hi: `इस बारे में दो अलग जवाब मिले हैं — कौन-सा फ़ाइनल है? ${base}`,
          mr: `याबद्दल दोन वेगळी उत्तरे मिळाली आहेत — कोणते अंतिम आहे? ${base}`,
          ta: `இதற்கு இரண்டு வெவ்வேறு பதில்கள் வந்துள்ளன — எது இறுதியானது? ${base}`,
        }[lang],
        options,
      };
  }
}

/** Hinglish, Hindi, Marathi and Tamil versions of one question (missing when there is no fixed translation). */
export function translateQuestion(spec: QuestionSpec): Translations {
  const out: Translations = {};
  for (const lang of ["hinglish", "hi", "mr", "ta"] as const) {
    const t = one(spec, lang);
    if (t) out[lang] = t;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Message wrappers for WhatsApp / email
// ---------------------------------------------------------------------------------------------

export const MESSAGE_TEXT: Record<QLang, { waIntro: string; waOutro: string; hi: string; emailIntro: string; emailOutro: string; signoff: string; options: string }> = {
  en: {
    waIntro: "Hi! Thanks for the details. A few quick questions before I share a quote:",
    waOutro: "Thanks!",
    hi: "Hi,",
    emailIntro: "Thank you for reaching out. Before I prepare a quote, could you help me with a few details?",
    emailOutro: "Once I have these, I will send a clear scope and quote.",
    signoff: "Best regards,",
    options: "Options",
  },
  hinglish: {
    waIntro: "Namaste! Details ke liye thanks. Quote bhejne se pehle kuch chhote sawaal:",
    waOutro: "Thank you!",
    hi: "Namaste,",
    emailIntro: "Contact karne ke liye dhanyavaad. Quote banane se pehle, kya aap yeh thodi jaankari de sakte hain?",
    emailOutro: "Yeh jawab milte hi saaf scope aur quote bhej diya jayega.",
    signoff: "Dhanyavaad,",
    options: "Options",
  },
  hi: {
    waIntro: "नमस्ते! जानकारी के लिए धन्यवाद। कोटेशन भेजने से पहले कुछ छोटे सवाल:",
    waOutro: "धन्यवाद!",
    hi: "नमस्ते,",
    emailIntro: "संपर्क करने के लिए धन्यवाद। कोटेशन बनाने से पहले, क्या आप ये कुछ जानकारी दे सकते हैं?",
    emailOutro: "ये जवाब मिलते ही साफ़ स्कोप और कोटेशन भेज दिया जाएगा।",
    signoff: "धन्यवाद सहित,",
    options: "विकल्प",
  },
  mr: {
    waIntro: "नमस्कार! माहितीबद्दल धन्यवाद. कोटेशन पाठवण्यापूर्वी काही छोटे प्रश्न:",
    waOutro: "धन्यवाद!",
    hi: "नमस्कार,",
    emailIntro: "संपर्क केल्याबद्दल धन्यवाद. कोटेशन तयार करण्यापूर्वी, कृपया ही थोडी माहिती द्याल का?",
    emailOutro: "ही उत्तरे मिळाल्यावर मी स्पष्ट स्कोप आणि कोटेशन पाठवेन.",
    signoff: "धन्यवाद,",
    options: "पर्याय",
  },
  ta: {
    waIntro: "வணக்கம்! விவரங்களுக்கு நன்றி. விலைப்பட்டியல் அனுப்பும் முன் சில சிறிய கேள்விகள்:",
    waOutro: "நன்றி!",
    hi: "வணக்கம்,",
    emailIntro: "தொடர்பு கொண்டதற்கு நன்றி. விலைப்பட்டியல் தயாரிக்கும் முன், சில விவரங்களைத் தர முடியுமா?",
    emailOutro: "இவை கிடைத்ததும், தெளிவான வேலை வரம்பு மற்றும் விலைப்பட்டியலை அனுப்புகிறேன்.",
    signoff: "நன்றியுடன்,",
    options: "தேர்வுகள்",
  },
};
