import type { ICredentialService } from "@zcode/services";
import { logger } from "./logger.js";

function readOAuthUserId(rawUserInfo: string | null | undefined): string {
  if (!rawUserInfo) {
    return "";
  }

  try {
    const parsed = JSON.parse(rawUserInfo) as {
      id?: unknown;
      user_id?: unknown;
    };
    const id = typeof parsed.id === "string" ? parsed.id : "";
    const userId = typeof parsed.user_id === "string" ? parsed.user_id : "";
    return id.trim() || userId.trim();
  } catch {
    return "";
  }
}

/**
 * 远程控制外部 relay 的功能性身份读取：只读当前 OAuth 账号的 userId，
 * 用于配对鉴权；不做任何上报，也不修改或清理凭据。
 */
export function createRemoteControlUserIdLoader(
  credentialService: Pick<ICredentialService, "load">,
): () => Promise<string> {
  return async () => {
    try {
      const activeProvider = (await credentialService.load("oauth:active_provider"))?.trim() ?? "";
      if (!activeProvider) {
        return "";
      }

      const rawUserInfo = await credentialService.load(`oauth:${activeProvider}:user_info`);
      return readOAuthUserId(rawUserInfo);
    } catch (error) {
      // 只读入口：凭据读取失败（含解密失败）只降级为空身份，不抢在 host OAuthService
      // 之前对损坏凭据做半套清理，否则会漏掉派生模型 provider key 的 logout 收口。
      logger.warn("[remote-control] 读取远控身份失败，降级为匿名", { error });
      return "";
    }
  };
}

/** 仅给同一事件账号返回当前 ZCode JWT；不缓存、不修改登录凭据。 */
export function createRemoteControlAuthorizationLoader(
  credentialService: Pick<ICredentialService, "load">,
): (userId: string) => Promise<string | null> {
  return async (userId) => {
    if (!userId) return null;
    try {
      const provider = (await credentialService.load("oauth:active_provider"))?.trim();
      if (provider !== "zai" && provider !== "bigmodel") return null;
      const readUserId = async () =>
        readOAuthUserId(await credentialService.load(`oauth:${provider}:user_info`));
      if ((await readUserId()) !== userId) return null;
      const jwt = (await credentialService.load("zcodejwttoken"))?.trim();
      // 退出/切账号可能发生在异步读取期间；禁止将旧身份的 token 附到其他账号请求上。
      if (
        (await credentialService.load("oauth:active_provider"))?.trim() !== provider ||
        (await readUserId()) !== userId
      )
        return null;
      return jwt && /^[\x21-\x7e]+$/.test(jwt) ? `Bearer ${jwt}` : null;
    } catch {
      return null;
    }
  };
}
