import type { Metadata } from "next";
import { InspectorScreen } from "@/components/inspector/inspector-screen";

export const metadata: Metadata = {
  title: "MCP Inspector",
  description: "MCP 서버를 추가하고 tools, resources, prompts를 시험하는 화면",
};

export default function InspectorPage() {
  return <InspectorScreen />;
}
