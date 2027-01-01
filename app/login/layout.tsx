import { LangProvider } from "@/components/lang";
import { officeLang } from "@/lib/lang";

export default async function LoginLayout({ children }: { children: React.ReactNode }) {
  return <LangProvider lang={await officeLang()}>{children}</LangProvider>;
}
