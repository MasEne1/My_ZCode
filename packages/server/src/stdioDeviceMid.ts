import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { createUuid } from "@zcode/shared";
import { getAppConfigDir } from "@zcode/services/node";

export interface EnsureRemoteServerDeviceMidOptions {
  /** 仅测试注入；生产固定使用本文件的 ensureDeviceMid。 */
  ensureDeviceMid?: () => Promise<string>;
  log: (...args: unknown[]) => void;
}

/**
 * 远端 server 启动时确保所在主机拥有自己的 deviceMid。
 *
 * 远程工作区（SSH/WSL/Docker）里没有 Desktop main 进程，过去没有任何进程会在远端主机
 * 写设备身份文件，而 buildZCodeSourceHeaders() 只读不生成。3.12.0 起 Start Plan 权益由
 * 远端自己查询，billing/balance 请求因缺 X-Device-Mid 被服务端拒绝为 parameter error，远程工作区
 * 看不到 Start Plan 模型。Desktop main 通过 ensureDesktopDeviceMidSync 承担本地的这一职责，这里让
 * 远端 stdio entry 承担同一职责，复用同一个文件、字段与锁，与同机 zcode-cli 共享同一个设备身份。
 *
 * 分支说明：上游实现位于 services 的 telemetryCore（遥测上报管线，已随分支裁剪删除）；
 * deviceMid 本身是设备标识功能性数据（NOTICE 披露保留），这里按 desktopDeviceMidSync 的
 * 同步原子写语义就地内联：缺 deviceMid 才生成并写回，保留 state 其余字段。
 *
 * 失败不阻断启动：设备标识缺失只会让 ZCode endpoint 请求少一个 header（与修复前行为一致），
 * 远端 server 的其余能力不依赖它；这里记录 warn 并保留原因，不伪造设备 ID。
 */
export async function ensureRemoteServerDeviceMid(
  options: EnsureRemoteServerDeviceMidOptions,
): Promise<string | undefined> {
  const ensureDeviceMid = options.ensureDeviceMid ?? ensureDeviceMidInline;
  try {
    return await ensureDeviceMid();
  } catch (error) {
    options.log(
      "telemetry deviceMid 初始化失败，ZCode endpoint 请求将不带 X-Device-Mid:",
      error instanceof Error ? error.message : String(error),
    );
    return undefined;
  }
}

function ensureDeviceMidInline(): string {
  try {
    const stateFile = join(getAppConfigDir(), "telemetry-state.json");
    const state = readTelemetryStateSync(stateFile);
    if (typeof state.deviceMid === "string" && state.deviceMid) {
      return state.deviceMid;
    }
    const deviceMid = createUuid();
    state.deviceMid = deviceMid;
    writeTelemetryStateSync(stateFile, state);
    return deviceMid;
  } catch {
    // fs / JSON 异常兜底：不阻断启动，仅本次请求缺 X-Device-Mid。
    return createUuid();
  }
}

function readTelemetryStateSync(stateFile: string): Record<string, unknown> {
  try {
    const raw = readFileSync(stateFile, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function writeTelemetryStateSync(stateFile: string, state: Record<string, unknown>): void {
  const dir = dirname(stateFile);
  mkdirSync(dir, { recursive: true });
  const tempFile = `${stateFile}.${process.pid}.tmp`;
  writeFileSync(tempFile, JSON.stringify(state, null, 2), "utf-8");
  renameSync(tempFile, stateFile);
}
