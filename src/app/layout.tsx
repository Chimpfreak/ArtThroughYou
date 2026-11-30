import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = { title:'Five Eras of Money — a money story for FAB customers', description:'An interactive journey through five eras of money in the UAE, where six personal choices reveal your money persona, paint your future goal, and suggest FAB products that may suit you.' };
export default function RootLayout({children}:{children:ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
