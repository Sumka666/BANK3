import type { Metadata } from "next";
import "./globals.css";
import "./banking.css";
import { BankSessionProvider } from "@/components/bank-session";

export const metadata: Metadata = {
  title: "Голомт банк | Интернэт банк",
  description: "Голомт банкны интернэт банкны үйлчилгээ",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mn" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <BankSessionProvider>{children}</BankSessionProvider>
      </body>
    </html>
  );
}
