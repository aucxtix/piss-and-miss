export type VoiceCategory =
  | 'welcome'
  | 'perfect'
  | 'hit'
  | 'nearMiss'
  | 'miss'
  | 'blocked'
  | 'lowPressure'
  | 'highPressure'
  | 'hardLevel'
  | 'fail'
  | 'secret'
  | 'trickRing'
  | 'chaos'
  | 'sunNight';

export interface VoiceLine {
  id: string;
  text: string;
  pitch: number;
  rate: number;
}

export const VOICE_LINES: Record<VoiceCategory, VoiceLine[]> = {
  welcome: [
    { id: 'w1', text: 'Chalo bhai, shuru karte hain!', pitch: 1.15, rate: 1.05 },
    { id: 'w2', text: 'Target saamne hai, dhyaan se!', pitch: 1.05, rate: 1.0 },
    { id: 'w3', text: 'Aaj balti bhar ke hi jaana hai!', pitch: 1.1, rate: 1.05 },
  ],
  perfect: [
    { id: 'p1', text: 'AREEE WAH! Kya aim lagaya hai!', pitch: 1.3, rate: 1.1 },
    { id: 'p2', text: 'Bhai, ye toh sniper nikla!', pitch: 1.25, rate: 1.08 },
    { id: 'p3', text: 'Perfect shot! Kya baat hai!', pitch: 1.2, rate: 1.05 },
    { id: 'p4', text: 'Seedha bullseye! Olympic gold pakka!', pitch: 1.28, rate: 1.1 },
  ],
  hit: [
    { id: 'h1', text: 'Shabash! Seedha balti ke andar!', pitch: 1.15, rate: 1.05 },
    { id: 'h2', text: 'Ek number shot tha bhai!', pitch: 1.1, rate: 1.02 },
    { id: 'h3', text: 'Kya perfect timing lagaya!', pitch: 1.2, rate: 1.05 },
  ],
  nearMiss: [
    { id: 'nm1', text: 'Arre baal-baal bacha! Thoda sa aur!', pitch: 1.25, rate: 1.1 },
    { id: 'nm2', text: 'Balti ke kinare pe lag ke wapas aa gaya!', pitch: 1.15, rate: 1.05 },
    { id: 'nm3', text: 'Bas do inch door tha yaar!', pitch: 1.2, rate: 1.08 },
  ],
  miss: [
    { id: 'm1', text: 'Oye! Target udhar hai!', pitch: 1.2, rate: 1.1 },
    { id: 'm2', text: 'Bhai, practice kar le pehle!', pitch: 0.95, rate: 1.0 },
    { id: 'm3', text: 'Itna bhi confidence achha nahi hota!', pitch: 1.05, rate: 1.02 },
    { id: 'm4', text: 'Ye shot tha ya vacation trip?', pitch: 1.1, rate: 1.05 },
    { id: 'm5', text: 'Arre yaar, phir miss!', pitch: 0.9, rate: 1.0 },
  ],
  blocked: [
    { id: 'b1', text: 'Deewar mein de maara! Upar se daal!', pitch: 1.1, rate: 1.06 },
    { id: 'b2', text: 'Obstacle ne rasta rok liya bhai!', pitch: 1.0, rate: 1.05 },
    { id: 'b3', text: 'Thoda angle badhao, seedha takra gaya!', pitch: 1.12, rate: 1.03 },
  ],
  lowPressure: [
    { id: 'lp1', text: 'Bhai, battery low hai kya?', pitch: 0.92, rate: 0.95 },
    { id: 'lp2', text: 'Thoda confidence toh la!', pitch: 1.05, rate: 1.0 },
  ],
  highPressure: [
    { id: 'hp1', text: 'Arre control kar apne emotions!', pitch: 1.32, rate: 1.15 },
    { id: 'hp2', text: 'Itna josh bhi theek nahi hai!', pitch: 1.25, rate: 1.12 },
  ],
  hardLevel: [
    { id: 'hl1', text: 'Ab aayega asli test!', pitch: 0.95, rate: 1.0 },
    { id: 'hl2', text: 'Is baar luck nahi, skill chahiye!', pitch: 0.98, rate: 0.98 },
    { id: 'hl3', text: 'Agla level aur dangerous hone wala hai!', pitch: 1.02, rate: 1.02 },
  ],
  fail: [
    { id: 'f1', text: 'Koi nahi, dobara try kar. Iss baar dimaag bhi laga lena!', pitch: 0.95, rate: 1.02 },
    { id: 'f2', text: 'Balti sookhi reh gayi bhai! Retry maar!', pitch: 1.05, rate: 1.05 },
  ],
  secret: [
    { id: 's1', text: 'OHO! Secret golden pot dhoond liya!', pitch: 1.35, rate: 1.1 },
    { id: 's2', text: 'Chhupa hua khazana mil gaya bhai!', pitch: 1.28, rate: 1.08 },
  ],
  trickRing: [
    { id: 'tr1', text: 'Ring ke beech se! Wah re Ustad!', pitch: 1.28, rate: 1.1 },
    { id: 'tr2', text: 'Style points +200! Swag dekh!', pitch: 1.22, rate: 1.08 },
  ],
  chaos: [
    { id: 'ch1', text: 'Hawa badal gayi bhai, sambhal ke!', pitch: 1.25, rate: 1.12 },
    { id: 'ch2', text: 'Chaos event shuru! Aankhein khuli rakh!', pitch: 1.2, rate: 1.1 },
  ],
  sunNight: [
    { id: 'sn1', text: 'Arre bhai! Suraj hi bujha diya! Raat ho gayi!', pitch: 1.3, rate: 1.08 },
    { id: 'sn2', text: 'Kya pressure tha yaar! Suraj thanda kar diya, good night!', pitch: 1.25, rate: 1.06 },
  ],
};
