"use client"

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from "@ui-sdk/react/carousel"
import { useState } from "react"

type GalleryProps = { label: string; images: { src: string; alt: string }[] }

const pad = (n: number) => String(n).padStart(2, "0")

function Gallery({ label, images }: GalleryProps) {
  const [page, setPage] = useState(1)
  return (
    <Carousel aria-label={label} page={page} onPageChange={setPage}>
      <CarouselViewport>
        <CarouselContent>
          {images.map((image) => (
            <CarouselItem key={image.src} aria-label={image.alt}>
              <img src={image.src} alt={image.alt} draggable={false} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </CarouselViewport>
      <nav aria-label="Photos">
        <CarouselPrevious aria-label="Previous photo">{"<"}</CarouselPrevious>
        <output>
          {pad(page)}/{pad(images.length)}
        </output>
        <CarouselNext aria-label="Next photo">{">"}</CarouselNext>
      </nav>
    </Carousel>
  )
}

export { Gallery }
