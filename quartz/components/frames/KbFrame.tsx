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
    const readingOrder = [
      ["projects/lua-通信系统仿真", "Lua 通信系统仿真"],
      ["projects/树莓派-5-建图导航机器人", "树莓派 5 建图导航"],
      ["projects/uav-dettrack-无人机检测跟踪", "UAV-DetTrack"],
      ["notes/redis-持久化", "Redis 持久化"],
      ["notes/http-缓存", "HTTP 缓存"],
      ["notes/qpsk-与信道编码", "QPSK 与信道编码"],
      ["notes/瑞利衰落与均衡", "瑞利衰落与均衡"],
      ["notes/slam-与导航", "SLAM 与导航"],
      ["notes/前沿探索算法", "前沿探索算法"],
    ] as const
    const orderIndex = readingOrder.findIndex(([item]) => item === slug)
    const previous = orderIndex > 0 ? readingOrder[orderIndex - 1] : null
    const next = orderIndex >= 0 && orderIndex < readingOrder.length - 1 ? readingOrder[orderIndex + 1] : null

    return (
      <>
        <div class="kb-progress" aria-hidden="true">
          <span />
        </div>
        <a class="kb-skip" href="#kb-main">
          跳到正文
        </a>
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
          <main class="center" id="kb-main">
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
            {orderIndex >= 0 && (
              <nav class="kb-pager" aria-label="前后篇">
                {previous ? (
                  <a href={href(previous[0])}>
                    <span>上一篇</span>
                    <strong>{previous[1]}</strong>
                  </a>
                ) : (
                  <span />
                )}
                {next ? (
                  <a class="kb-pager-next" href={href(next[0])}>
                    <span>下一篇</span>
                    <strong>{next[1]}</strong>
                  </a>
                ) : (
                  <span />
                )}
              </nav>
            )}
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
        <button class="kb-top" type="button" hidden>
          回到顶部
        </button>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){if(window.__kbChrome)return;window.__kbChrome=1;function sync(){var bar=document.querySelector(".kb-progress>span");var top=document.querySelector(".kb-top");var max=document.documentElement.scrollHeight-window.innerHeight;var p=max>0?window.scrollY/max:0;if(bar)bar.style.width=(Math.min(1,Math.max(0,p))*100)+"%";if(top)top.hidden=window.scrollY<480}window.addEventListener("scroll",sync,{passive:true});document.addEventListener("nav",function(){requestAnimationFrame(sync)});document.addEventListener("click",function(e){var btn=e.target&&e.target.closest&&e.target.closest(".kb-top");if(!btn)return;window.scrollTo({top:0,behavior:"smooth"})});sync()})();`,
          }}
        />
      </>
    )
  },
}
