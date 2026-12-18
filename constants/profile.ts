// Adwaith's contact details: the single place to edit them.
// Contacts, the Resume window, Terminal, Safari's favourites, Siri and the page metadata all read from here.
// What's on the résumé itself lives in constants/resume.ts.

export const PROFILE = {
  name: "Adwaith Kalabham Vinod",
  firstName: "Adwaith",
  lastName: "Kalabham Vinod",
  initials: "AK",
  title: "Full Stack Developer",
  city: "Kochi",
  country: "India",
  location: "Kochi, India",
  email: "adwaithkalabham@gmail.com",
  phone: "9037426810",
  website: "https://adwaith-kalabham.vercel.app/",
  github: "https://github.com/vyaveta",
  linkedin: "https://www.linkedin.com/in/adwaith-kalabham-a601a6244/",
  /** The readable part of the LinkedIn address, for the contact card. */
  linkedinHandle: "adwaith-kalabham",
  resume: "/files/resume.pdf",
  resumeFileName: "Adwaith_Kalabham_Vinod_Resume.pdf",
} as const;

/** "github.com/vyaveta" from a full URL, for display. */
export const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** Phone number grouped for reading: 90374 26810. */
export const displayPhone = (phone: string) => phone.replace(/^(\d{5})(\d{5})$/, "$1 $2");

/** A vCard, so a recruiter can save the contact straight into their address book. */
export function vCard() {
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${PROFILE.lastName};${PROFILE.firstName};;;`,
    `FN:${PROFILE.name}`,
    `TITLE:${PROFILE.title}`,
    `EMAIL;TYPE=INTERNET:${PROFILE.email}`,
    `TEL;TYPE=CELL:${PROFILE.phone}`,
    `ADR;TYPE=HOME:;;;${PROFILE.city};;;${PROFILE.country}`,
    `URL:${PROFILE.website}`,
    `URL;TYPE=GitHub:${PROFILE.github}`,
    `URL;TYPE=LinkedIn:${PROFILE.linkedin}`,
    "END:VCARD",
  ].join("\r\n");
}
