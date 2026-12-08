import { api, ApiError, shortTime } from "./client";

export type DemoArea = {
  id: string;
  name_bn: string;
  description: string;
  updated_at: string;
  power_status: "unknown";
};
export async function fetchAreas(signal: AbortSignal): Promise<DemoArea[]> {
  let data: { data_mode: string; items: DemoArea[] };
  try {
    data = await api("/api/demo/areas", { signal });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
  if (data.data_mode !== "demonstration" || !Array.isArray(data.items))
    throw new Error("তথ্যের ধরন সঠিক নয়।");
  return data.items;
}
export function formatTime(value: string) {
  return shortTime(value);
}
