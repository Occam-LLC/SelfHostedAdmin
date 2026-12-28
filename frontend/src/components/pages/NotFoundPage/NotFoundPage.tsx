import { NotFound } from "@components/organisms/dashboard";

export function NotFoundPage() {
  return <NotFound list={{ href: "/", name: "overview" }} />;
}
