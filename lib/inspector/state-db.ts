import { createSupabase } from "@/lib/supabase/server";

type ServerRow = {
  id: string;
  name: string;
  transport: string;
  command: string;
  args: unknown;
  cwd: string;
  url: string;
  connection_id: string | null;
  catalog: unknown;
  remote_name: string | null;
  remote_version: string | null;
  instructions: string | null;
  sort_order: number;
};

type PairRow = {
  server_id: string;
  kind: string;
  position: number;
  pair_key: string;
  pair_value: string;
};

type StateRow = { selected_server_id: string | null; workspace: unknown };

export async function loadInspectorRecord(): Promise<unknown | null> {
  const supabase = createSupabase();
  const [servers, pairs, state] = await Promise.all([
    supabase.from("mcp_servers").select("*").order("sort_order", { ascending: true }),
    supabase.from("mcp_server_pairs").select("server_id, kind, position, pair_key, pair_value").order("position", { ascending: true }),
    supabase.from("inspector_state").select("selected_server_id, workspace").eq("id", 1).maybeSingle(),
  ]);
  if (servers.error) throw servers.error;
  if (pairs.error) throw pairs.error;
  if (state.error) throw state.error;

  const serverRows = (servers.data ?? []) as ServerRow[];
  const pairRows = (pairs.data ?? []) as PairRow[];
  const stateRow = (state.data ?? null) as StateRow | null;
  if (serverRows.length === 0 && !stateRow) return null;

  const env = new Map<string, { key: string; value: string }[]>();
  const headers = new Map<string, { key: string; value: string }[]>();
  for (const pair of pairRows) {
    const target = pair.kind === "header" ? headers : env;
    const list = target.get(pair.server_id) ?? [];
    list.push({ key: pair.pair_key, value: pair.pair_value });
    target.set(pair.server_id, list);
  }

  return {
    selectedId: stateRow?.selected_server_id ?? null,
    workspace: stateRow?.workspace ?? {},
    servers: serverRows.map((server) => ({
      id: server.id,
      name: server.name,
      transport: server.transport,
      command: server.command,
      args: server.args,
      cwd: server.cwd,
      env: env.get(server.id) ?? [],
      url: server.url,
      headers: headers.get(server.id) ?? [],
      ...(server.connection_id ? { connectionId: server.connection_id } : {}),
      ...(server.catalog ? { catalog: server.catalog } : {}),
      ...(server.remote_name ? { remoteName: server.remote_name } : {}),
      ...(server.remote_version ? { remoteVersion: server.remote_version } : {}),
      ...(server.instructions ? { instructions: server.instructions } : {}),
    })),
  };
}

export async function replaceInspectorState(payload: unknown): Promise<void> {
  const supabase = createSupabase();
  const { error } = await supabase.rpc("replace_inspector_state", { payload });
  if (error) throw error;
}
