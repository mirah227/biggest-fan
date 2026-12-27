// The one switch for the full passport. false: the page looks the same but the passport button is off. The quick X ID works and saved passports still open.
// To bring it back, set this to true AND set PASSPORT=true in public/index.html (a test checks that they match).
export const PASSPORT = false;
export const passportOpen = () => (process.env.PASSPORTS ? process.env.PASSPORTS === 'on' : PASSPORT);
