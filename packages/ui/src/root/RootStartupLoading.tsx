import type { ReactNode } from "react";
import brandIcon from "@/assets/brand-icon.png";

interface RootStartupLoadingProps {
  label: string;
  children?: ReactNode;
  busy?: boolean;
}

export function RootStartupLoading({ label, children, busy = true }: RootStartupLoadingProps) {
  return (
    <div
      // Web 端全局 html/body/#root 为 Electron 透明背景让路，React 接管后会替换 HTML 启动壳。
      // 这里必须由阻塞态自身承接主题背景，否则远控链接会在 Root 恢复期间继续露出浏览器白底。
      className="flex h-full min-h-dvh flex-col items-center justify-center gap-6 bg-background text-foreground"
      role="status"
      aria-busy={busy}
      aria-label={label}
      data-testid="root-startup-loading"
    >
      <ZCodeStartupLogoBadge />
      {children}
    </div>
  );
}

/** 初始化与引导共用品牌图标;隐私定制:去掉原 Z 标志的壳与动画,只保留素图标。 */
export function ZCodeStartupLogoBadge({
  size = "default",
}: {
  animated?: boolean;
  size?: "default" | "titlebar";
}) {
  if (size === "titlebar") {
    return (
      <img
        src={brandIcon}
        alt=""
        data-desktop-logo-badge="true"
        className="pointer-events-none size-5 select-none"
        aria-hidden="true"
        draggable={false}
      />
    );
  }
  return (
    <img
      src={brandIcon}
      alt=""
      className="size-20 rounded-2xl"
      aria-hidden="true"
      draggable={false}
    />
  );
}
