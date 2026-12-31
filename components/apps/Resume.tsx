"use client";

import { Download, Eye, Play } from "lucide-react";
import { WindowTitlebar, useOpenApp } from "@/components/window-manager/window";
import { requestVideo } from "@/lib/player";
import { PROFILE, displayPhone } from "@/constants/profile";
import { companyName, EDUCATION, EXPERIENCE, PROJECTS, SKILLS, SUMMARY } from "@/constants/resume";
import { videoForProject } from "@/constants/videos";

const external = { target: "_blank", rel: "noreferrer" } as const;

/** The résumé laid out as a page, like a PDF open in Preview, with the PDF itself one click away. */
export default function Resume() {
  const openApp = useOpenApp();
  const watch = (videoId: string) => {
    requestVideo(videoId);
    openApp("player");
  };

  return (
    <>
      <WindowTitlebar title="Resume" />
      <div className="resume-view">
        <div className="resume-actions">
          <a href={PROFILE.resume} {...external}><Eye size={14} aria-hidden="true" />Open PDF</a>
          <a href={PROFILE.resume} download={PROFILE.resumeFileName} className="is-primary"><Download size={14} aria-hidden="true" />Download</a>
        </div>

        <article className="resume-page">
          <header>
            <h1>{PROFILE.name}</h1>
            <p>{PROFILE.title} · {PROFILE.location}</p>
            <p className="resume-contacts">
              <a href={`tel:${PROFILE.phone}`}>{displayPhone(PROFILE.phone)}</a>
              <a href={`mailto:${PROFILE.email}`}>{PROFILE.email}</a>
              <a href={PROFILE.linkedin} {...external}>LinkedIn</a>
              <a href={PROFILE.github} {...external}>GitHub</a>
              <a href={PROFILE.website} {...external}>Website</a>
            </p>
          </header>

          <section>
            <h2>About me</h2>
            <p>{SUMMARY}</p>
          </section>

          <section>
            <h2>Technical skills</h2>
            <dl className="resume-skills">
              {SKILLS.map((group) => (
                <div key={group.category}>
                  <dt>{group.category}</dt>
                  <dd>{group.items.join(", ")}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2>Work experience</h2>
            {EXPERIENCE.map((job) => (
              <div key={job.company} className="resume-entry">
                <div className="resume-entry-line">
                  <h3>{companyName(job)}</h3>
                  <span className="resume-muted">{job.from} – {job.to}</span>
                </div>
                <div className="resume-entry-line resume-muted">
                  <span>{job.role}</span>
                  <span>{job.place}</span>
                </div>
                <ul>
                  {job.highlights.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            ))}
          </section>

          <section>
            <h2>Projects</h2>
            {PROJECTS.map((project) => {
              const video = videoForProject(project.id);
              return (
                <div key={project.id} className="resume-entry">
                  <div className="resume-entry-line">
                    <h3>{project.name}</h3>
                    <span className="resume-entry-links">
                      {video && (
                        <button type="button" className="resume-watch" onClick={() => watch(video.id)}>
                          <Play size={11} fill="currentColor" strokeWidth={0} aria-hidden="true" />Watch intro
                        </button>
                      )}
                      <a href={project.url} {...external} aria-label={`${project.name}: ${project.link}`}>{project.link}</a>
                    </span>
                  </div>
                  <p>{project.summary}</p>
                  <p className="resume-muted">{project.tech.join(" · ")}</p>
                </div>
              );
            })}
          </section>

          <section>
            <h2>Education</h2>
            {EDUCATION.map((item) => (
              <div key={item.course} className="resume-entry">
                <div className="resume-entry-line">
                  <h3>{item.school}</h3>
                  <span className="resume-muted">{item.from} – {item.to}</span>
                </div>
                <p>{item.course}</p>
              </div>
            ))}
          </section>
        </article>
      </div>
    </>
  );
}
