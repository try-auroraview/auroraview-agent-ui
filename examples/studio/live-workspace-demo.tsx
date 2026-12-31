import { useEffect, useState } from "react";
import { createAgentHostIconResolver, type AgentGalleryImage, type AgentHostIconResolver } from "@auroraview/agent-ui";
import { LiveWorkspaceExample } from "../integration/live-workspace.js";

/** The optional host pack lives beside a private Studio build, outside the public source tree. */
export function LiveReview({ images, hostIcons }: { images: readonly AgentGalleryImage[]; hostIcons: boolean }) {
  const [resolver, setResolver] = useState<AgentHostIconResolver>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!hostIcons) return;
    const controller = new AbortController();
    const root = new URL("./host-icons/", location.href);
    fetch(new URL("manifest.json", root), { signal: controller.signal, redirect: "error" })
      .then(response => {
        if (!response.ok) throw new Error("Host pack unavailable");
        return response.json();
      })
      .then(pack => {
        const resolve = createAgentHostIconResolver(pack, asset => new URL(asset.file, root).href);
        if (!controller.signal.aborted) setResolver(() => resolve);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [hostIcons]);
  if (failed) return <p role="alert">本地标识包不可用，请检查 host-icons/manifest.json。</p>;
  return <LiveWorkspaceExample images={images} resolveIcon={resolver} />;
}
