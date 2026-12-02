import type { Metadata } from "next";
import Link from "next/link";
import { Empty } from "@/components/lab/Entries";
import PageHeader from "@/components/lab/PageHeader";
import { fmtDate, getAllListEntries } from "@/lib/content";
import { SOCIALS } from "@/lib/socials";

export const metadata: Metadata = { title: "Video logs · BBU", description: "Every post with a video, and the timestamped log that goes with it." };

// Reads D1 on each request, like the module pages.
export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const logs = (await getAllListEntries()).filter((e) => e.video);
  const yt = SOCIALS.find((s) => /youtube/i.test(s.label));
  return (
    <div className="videos">
      <PageHeader
        trail={[{ href: "/journal", label: "Module 04 · Journal" }, { label: "Video logs" }]}
        title="Video logs"
        aside={<span className="modhead-count">{logs.length} {logs.length === 1 ? "video" : "videos"}</span>}
        lede={<p>Every post with a video. When a post logs what happened at each moment, the log sits under the player on a tape: click a line and the video jumps there, and failures caught on camera show where they happened. Videos load from YouTube only when you press play.</p>}
      />
      <section className="lab-sec">
        {logs.length ? (
          <ol className="vl-list">
            {logs.map((e) => {
              const v = e.video!;
              const open = e.failures.filter((f) => f.status !== "fixed").length;
              return (
                <li key={`${e.kind}/${e.slug}`}>
                  <Link href={`/${e.kind}/${e.slug}`} className="vl-row">
                    <span className={`vl-thumb is-${v.platform}`}>
                      {v.platform === "youtube"
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" decoding="async" />
                        : <span>Instagram {v.kind === "reel" ? "reel" : "post"}</span>}
                    </span>
                    <span className="vl-body">
                      <span className="vl-date">{fmtDate(e.date)}</span>
                      <span className="vl-title">{e.title}</span>
                      <span className="vl-meta">
                        {e.marks.length ? `${e.marks.length} log ${e.marks.length === 1 ? "entry" : "entries"}` : "No timestamped log"}
                        {e.failures.length ? ` · ${e.failures.length} ${e.failures.length === 1 ? "failure" : "failures"}${open ? `, ${open} open` : ""}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        ) : (
          <Empty title="Tape loaded, nothing recorded.">
            <p>No posts with a video are published yet. Videos go up on {yt ? <a href={yt.href} target="_blank" rel="noreferrer">YouTube</a> : "YouTube"} first; each one that comes with a written log lands here, with the log on a tape you can click through.</p>
          </Empty>
        )}
      </section>
    </div>
  );
}
