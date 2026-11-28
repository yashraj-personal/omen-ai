const HINGLISH_WORDS = new Set(
  'hai hain kya kyu kyun kaise kaisa kaisi nahi nahin haan acha accha achha bhai yaar yar mera meri mere tera teri tere tum tu aap mujhe tujhe kuch bahut bohot bhi kar karo karna raha rahi rahe tha thi the hoga hogi matlab samajh bata batao chal chalo abhi kal aaj kab kahan kaun kyunki lekin aur toh ho gaya gayi wala wali dost pyaar dil'.split(
    ' ',
  ),
)

export type DetectedLanguage = 'Hindi' | 'Hinglish' | 'English'

export function detectLanguage(text: string): DetectedLanguage {
  if (/[\u0900-\u097F]/.test(text)) return 'Hindi'
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  if (!words.length) return 'English'
  const hits = words.filter((w) => HINGLISH_WORDS.has(w)).length
  return hits >= 2 || hits / words.length >= 0.2 ? 'Hinglish' : 'English'
}

export function speechLangFor(text: string) {
  return detectLanguage(text) === 'English' ? 'en-IN' : 'hi-IN'
}
