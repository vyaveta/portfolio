// Adwaith's contact details: the single place to edit them.
// Contacts, Terminal, Safari's favourites and Siri all read from here.

export const PROFILE = {
  name: "Adwaith Kalabham",
  firstName: "Adwaith",
  lastName: "Kalabham",
  initials: "AK",
  title: "Full Stack Developer",
  email: "adwaithkalabham@gmail.com",
  phone: "9037426810",
  github: "https://github.com/vyaveta",
  linkedin: "https://www.linkedin.com/in/adwaith-kalabham-a601a6244/",
  resume: "/files/resume.pdf",
  resumeFileName: "Adwaith_Kalabham_Resume.pdf",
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
    `URL;TYPE=GitHub:${PROFILE.github}`,
    `URL;TYPE=LinkedIn:${PROFILE.linkedin}`,
    "END:VCARD",
  ].join("\r\n");
}
