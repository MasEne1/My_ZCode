// 设置页插件管理薄服务实现——plugins/* 旧协议词的唯一 host 侧消费点。
// 插件安装/市场/启停的事实源在 zcode-cli 进程（读写 ~/.zcode 插件目录并热更新
// 运行态），host 无副本，故实现保持 agent 协议往返；收敛价值在 UI 层不再直触
// IZCodeAgentService，词表消费面从 UI 散点收拢到本文件一处。
import type { IZCodeAgentService } from "../zcode-agent/zcodeAgent.js";
import type { IPluginManagementService } from "./pluginManagement.js";

/** 插件管理变更成功的信号（Window Host 侧）。action 与上游遥测的动作名相同。 */
export interface PluginMutationSucceededEvent {
  /** install、uninstall、update、restore、configure、reset_config、enable、disable、source_* 等。 */
  action: string;
  pluginId?: string;
  scope?: "user" | "workspace";
}

export interface PluginManagementServiceDependencies {
  /**
   * 插件清单「变了」的 Window Host 侧信号：安装、卸载、启停、配置等变更成功返回后调用。
   * 扩展进程据此重读插件清单（docs/plugins/extension-host.md §3.4、§13）；配置与重置还通知该插件的
   * settings.onDidChange（§16.7）。dryRun 不触发。
   */
  onMutationSucceeded?: (event: PluginMutationSucceededEvent) => void;
  zcodeAgentService: Pick<
    IZCodeAgentService,
    | "listPlugins"
    | "getPluginReferenceCatalog"
    | "resolveSuggestedPluginReference"
    | "onDynamicPluginOperationProgress"
    | "getPluginsOverview"
    | "addPluginMarketplace"
    | "removePluginMarketplace"
    | "updatePluginMarketplace"
    | "installPlugin"
    | "cancelPluginOperation"
    | "uninstallPlugin"
    | "updatePlugin"
    | "restoreBuiltinPlugin"
    | "configurePlugin"
    | "resetPluginConfig"
    | "validatePlugin"
    | "describePlugin"
    | "setPluginEnabled"
    | "setWorkspacePluginTrust"
  >;
}

export function createPluginManagementService(
  dependencies: PluginManagementServiceDependencies,
): IPluginManagementService {
  const agent = dependencies.zcodeAgentService;
  // 变更类操作成功返回后通知 Window Host（本分支插件生命周期遥测已裁剪，只保留信号面）。
  const observe = async <T>(
    action: string,
    params: { pluginId?: string; scope?: "user" | "workspace"; dryRun?: boolean },
    invoke: () => Promise<T>,
  ): Promise<T> => {
    const result = await invoke();
    if (!params.dryRun) {
      // 通知方故障不能改变已成功的业务返回。
      try {
        dependencies.onMutationSucceeded?.({
          action,
          ...(params.pluginId ? { pluginId: params.pluginId } : {}),
          ...(params.scope ? { scope: params.scope } : {}),
        });
      } catch {
        /* 观察者自行记录错误。 */
      }
    }
    return result;
  };
  return {
    listPlugins: (params) => agent.listPlugins(params),
    getPluginReferenceCatalog: (params) => agent.getPluginReferenceCatalog(params),
    resolveSuggestedPluginReference: (params) => agent.resolveSuggestedPluginReference(params),
    onDynamicPluginOperationProgress: (operationId) =>
      agent.onDynamicPluginOperationProgress(operationId),
    getPluginsOverview: (params) => agent.getPluginsOverview(params),
    addPluginMarketplace: (params) =>
      observe("source_add", params, () => agent.addPluginMarketplace(params)),
    removePluginMarketplace: (params) =>
      observe("source_remove", params, () => agent.removePluginMarketplace(params)),
    updatePluginMarketplace: (params) =>
      observe("source_refresh", params, () => agent.updatePluginMarketplace(params)),
    installPlugin: (params) => observe("install", params, () => agent.installPlugin(params)),
    cancelPluginOperation: (params) => agent.cancelPluginOperation(params),
    uninstallPlugin: (params) => observe("uninstall", params, () => agent.uninstallPlugin(params)),
    updatePlugin: (params) => observe("update", params, () => agent.updatePlugin(params)),
    restoreBuiltinPlugin: (params) =>
      observe("restore", params, () => agent.restoreBuiltinPlugin(params)),
    configurePlugin: (params) => observe("configure", params, () => agent.configurePlugin(params)),
    resetPluginConfig: (params) =>
      observe("reset_config", params, () => agent.resetPluginConfig(params)),
    validatePlugin: (params) => agent.validatePlugin(params),
    describePlugin: (params) => agent.describePlugin(params),
    setPluginEnabled: (params) =>
      observe(params.enabled ? "enable" : "disable", params, () => agent.setPluginEnabled(params)),
    setWorkspacePluginTrust: (params) => agent.setWorkspacePluginTrust(params),
  };
}
