import { connection } from "next/server";
import { Playground } from "@/components/playground";
import { catalogSnapshot } from "@/lib/catalog";

export default async function Page() {
  await connection();
  return <Playground {...catalogSnapshot()} />;
}
