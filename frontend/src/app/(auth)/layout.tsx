export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen w-full flex-col bg-[#f8f9fc]">
      {children}
    </main>
  );
}
