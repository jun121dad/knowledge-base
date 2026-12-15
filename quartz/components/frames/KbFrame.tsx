import { PageFrame, PageFrameProps } from "./types"
import { siteBasePath } from "../../util/basePath"

/**
 * Top bar plus a content column and a right rail.
 * The left explorer is not rendered; section links live in the bar.
 */
export const KbFrame: PageFrame = {
  name: "kb",
  render({
    componentData,
    header,
    beforeBody,
    pageBody: Content,
    afterBody,
    right,
    footer,
  }: PageFrameProps) {
    const { cfg, ctx, fileData } = componentData
    const base = siteBasePath(ctx.argv, cfg.baseUrl)
    const home = base === "" ? "/" : base
    const slug = String(fileData.slug ?? "")
    const section = slug === "关于我" ? "about" : slug.startsWith("projects") ? "projects" : slug.startsWith("notes") ? "notes" : ""
    const href = (path: string) => `${base}/${path}`

    return (
      <>
        <header class="kb-bar">
          <a class="kb-brand" href={home}>
            <span class="kb-mark" aria-hidden="true" />
            <span>{cfg.pageTitle}</span>
          </a>
          <nav class="kb-nav" aria-label="目录">
            <a href={href("notes")} aria-current={section === "notes" ? "page" : undefined}>
              笔记
            </a>
            <a href={href("projects")} aria-current={section === "projects" ? "page" : undefined}>
              项目
            </a>
            <a href={href("关于我")} aria-current={section === "about" ? "page" : undefined}>
              关于
            </a>
          </nav>
          <div class="kb-tools">
            {header.map((HeaderComponent) => (
              <HeaderComponent {...componentData} />
            ))}
          </div>
        </header>
        <div class="kb-stage">
          <main class="center">
            <div class="page-header">
              <div class="popover-hint">
                {beforeBody.map((BodyComponent) => (
                  <BodyComponent {...componentData} />
                ))}
              </div>
            </div>
            <Content {...componentData} />
            <div class="page-footer">
              {afterBody.map((BodyComponent) => (
                <BodyComponent {...componentData} />
              ))}
            </div>
          </main>
          <aside class="kb-rail">
            {right.map((BodyComponent) => (
              <BodyComponent {...componentData} />
            ))}
          </aside>
        </div>
        {footer.map((FooterComponent) => (
          <FooterComponent {...componentData} />
        ))}
      </>
    )
  },
}
