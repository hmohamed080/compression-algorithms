import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Compression Algorithms Explorer',
  description:
    'An interactive tool for testing, comparing, and understanding seven classic lossless compression techniques. Built with Python, Tkinter, and clean MVC architecture.',
  openGraph: {
    title: 'Compression Algorithms Explorer',
    description:
      'Seven lossless algorithms. One interface. Compare Huffman, LZW, Arithmetic Coding, and more side by side.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
