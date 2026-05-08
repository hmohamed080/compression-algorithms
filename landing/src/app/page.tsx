import Nav from '@/components/Nav'
import Hero from '@/components/Hero'
import AlgorithmShowcase from '@/components/AlgorithmShowcase'
import CompressionDemo from '@/components/CompressionDemo'
import Architecture from '@/components/Architecture'
import PerformanceComparisons from '@/components/PerformanceComparisons'
import Features from '@/components/Features'
import GettingStarted from '@/components/GettingStarted'
import About from '@/components/About'
import Footer from '@/components/Footer'

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <AlgorithmShowcase />
        <CompressionDemo />
        <Architecture />
        <PerformanceComparisons />
        <Features />
        <GettingStarted />
        <About />
      </main>
      <Footer />
    </>
  )
}
