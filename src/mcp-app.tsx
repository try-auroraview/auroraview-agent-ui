"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { CallToolRequest, CallToolResult, ReadResourceRequest, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";

type RequestContext = Parameters<NonNullable<AppBridge["oncalltool"]>>[1];

export interface AgentMcpAppProps {
  toolName: string;
  resourceUri: string;
  sandboxUrl: URL;
  readResource: (params: ReadResourceRequest["params"], context: RequestContext) => Promise<ReadResourceResult>;
  toolInput?: Record<string, unknown>;
  toolResult?: CallToolResult;
  hostContext?: Parameters<AppBridge["setHostContext"]>[0];
  callTool?: NonNullable<AppBridge["oncalltool"]>;
  renderError?: (error: Error) => ReactNode;
}

function asError(reason: unknown) {
  return reason instanceof Error ? reason : new Error(String(reason));
}

function AppFrame({ toolName, resourceUri, sandboxUrl, readResource, toolInput, toolResult,
  hostContext, callTool, renderError }: AgentMcpAppProps) {
  const sandboxHref = sandboxUrl.href;
  const canCall = Boolean(callTool);
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ readResource, callTool, hostContext });
  const activeBridge = useRef<AppBridge | null>(null);
  const [readyBridge, setReadyBridge] = useState<AppBridge>();
  const [error, setError] = useState<Error>();

  useEffect(() => {
    callbacks.current = { readResource, callTool, hostContext };
  }, [readResource, callTool, hostContext]);

  useEffect(() => {
    if (readyBridge && hostContext) {
      readyBridge.setHostContext(hostContext);
    }
  }, [readyBridge, hostContext]);

  useEffect(() => {
    if (error) return;
    const abort = new AbortController();
    const iframe = document.createElement("iframe");
    iframe.title = `${toolName} app`;
    iframe.sandbox.add("allow-scripts", "allow-same-origin", "allow-forms");
    iframe.referrerPolicy = "no-referrer";
    const fail = (reason: unknown) => {
      if (!abort.signal.aborted) setError(asError(reason));
    };
    const unavailable = async () => { throw new Error("No related request for this resource load"); };
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let transport: Transport | undefined;

    async function connect() {
      const { AppBridge, PostMessageTransport, RESOURCE_MIME_TYPE } =
        await import("@modelcontextprotocol/ext-apps/app-bridge");
      if (abort.signal.aborted || !container.current) return;
      const bridge = new AppBridge(null, { name: "AuroraView Agent UI", version: "1" },
        canCall ? { serverTools: {} } : {});
      activeBridge.current = bridge;
      bridge.onopenlink = async () => ({ isError: true });
      if (canCall) {
        bridge.oncalltool = async (params, context) => {
          if (!callbacks.current.callTool) throw new Error("Tool calls are unavailable");
          return callbacks.current.callTool(params, context);
        };
      }
      bridge.onreadresource = (params, context) => {
        if (params.uri !== resourceUri) throw new Error("Resource is outside the current tool result");
        return callbacks.current.readResource(params, context);
      };
      bridge.onsandboxready = async () => {
        bridge.onsandboxready = undefined;
        clearTimeout(timeout);
        try {
          const result = await callbacks.current.readResource({ uri: resourceUri }, {
            signal: abort.signal,
            requestId: resourceUri,
            sendNotification: unavailable,
            sendRequest: unavailable,
          });
          if (abort.signal.aborted) return;
          const [content] = result.contents;
          if (result.contents.length !== 1 || content.uri !== resourceUri || content.mimeType !== RESOURCE_MIME_TYPE) {
            throw new Error("Expected a single MCP App HTML resource for the requested URI");
          }
          const html = "text" in content ? content.text
            : new TextDecoder().decode(Uint8Array.from(atob(content.blob), (char) => char.charCodeAt(0)));
          await bridge.sendSandboxResourceReady({ html });
        } catch (reason) {
          fail(reason);
        }
      };
      bridge.oninitialized = () => {
        if (!abort.signal.aborted) {
          if (callbacks.current.hostContext) bridge.setHostContext(callbacks.current.hostContext);
          setReadyBridge(bridge);
        }
      };
      bridge.onsizechange = ({ height }) => {
        if (height !== undefined && Number.isFinite(height) && height > 0) iframe.style.height = `${height}px`;
      };

      container.current.append(iframe);
      const target = iframe.contentWindow;
      if (!target) throw new Error("Could not create the MCP App sandbox window");
      const connection: Transport = new PostMessageTransport(target, target);
      transport = connection;
      await bridge.connect(connection);
      if (abort.signal.aborted) return;
      timeout = setTimeout(() => fail(new Error("Timed out waiting for the MCP App sandbox proxy")), 10_000);
      iframe.src = sandboxHref;
    }

    void connect().catch(fail);
    return () => {
      abort.abort();
      clearTimeout(timeout);
      activeBridge.current = null;
      void transport?.close().catch(() => {});
      iframe.remove();
    };
  }, [canCall, error, resourceUri, sandboxHref, toolName]);

  useEffect(() => {
    if (readyBridge) {
      void readyBridge.sendToolInput({ arguments: toolInput }).catch((error: unknown) => setError(asError(error)));
    }
  }, [readyBridge, toolInput]);

  useEffect(() => {
    if (readyBridge && toolResult) {
      void readyBridge.sendToolResult(toolResult).catch((error: unknown) => setError(asError(error)));
    }
  }, [readyBridge, toolResult]);

  return error && renderError ? renderError(error) : <>
    {error && <p role="alert">{error.message}</p>}
    <div className="av-agent-mcp-app" ref={container} hidden={Boolean(error)} />
  </>;
}

/** Render a tool's MCP App in the host's trusted sandbox proxy. */
export function AgentMcpApp(props: AgentMcpAppProps) {
  const { resourceUri, sandboxUrl, toolName, callTool, renderError } = props;
  const error = !resourceUri.startsWith("ui://") ? new Error("Expected an MCP Apps ui:// resource")
    : !["http:", "https:"].includes(sandboxUrl.protocol) || sandboxUrl.username || sandboxUrl.password
      ? new Error("Expected a credential-free HTTP(S) sandbox proxy URL")
      : undefined;
  if (error) return renderError ? renderError(error) : <p role="alert">{error.message}</p>;
  return <AppFrame key={JSON.stringify([toolName, resourceUri, sandboxUrl.href, Boolean(callTool)])} {...props} />;
}
