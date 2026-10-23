/**
 * 会话创建来源标记：上游原在遥测模块中定义；本分支遥测已移除，
 * 但任务分组与待恢复命令等本地功能仍依赖该来源分类，故保留为纯类型。
 */
export type SessionCreateSource = "group" | "project" | "session";

export type SessionCreateClientKind = "desktop" | "mobile" | "web";
