import CTA from '@/components/landing/CTA'
import FAQ from '@/components/landing/FAQ'
import Features from '@/components/landing/Features'
import Footer from '@/components/landing/Footer'
import Hero from '@/components/landing/Hero'
import HowItWorks from '@/components/landing/HowItWorks'
import MobileStickyBar from '@/components/landing/MobileStickyBar'
import Navbar from '@/components/landing/Navbar'
import Problem from '@/components/landing/Problem'
import RoleTabs from '@/components/landing/RoleTabs'
import ScrollProgress from '@/components/landing/ScrollProgress'
import Trust from '@/components/landing/Trust'

/** The public landing page: each section is its own component. */
export default function Landing() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift"
      >
        Skip to content
      </a>
      <ScrollProgress />
      <Navbar />
      <main id="main">
        <Hero />
        <Problem />
        <HowItWorks />
        <Features />
        <RoleTabs />
        <Trust />
        <FAQ />
        <CTA />
      </main>
      <Footer />
      <MobileStickyBar />
    </>
  )
}
