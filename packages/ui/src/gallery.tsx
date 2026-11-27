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

type GalleryImage = { src: string; alt: string }

type GalleryProps = { label: string; images: GalleryImage[] }

const pad = (n: number) => String(n).padStart(2, "0")

function Gallery({ label, images }: GalleryProps) {
  const [page, setPage] = useState(1)
  return (
    <Carousel aria-label={label} data-m="gallery" page={page} onPageChange={setPage}>
      <CarouselViewport>
        <CarouselContent>
          {images.map((image) => (
            <CarouselItem key={image.src} aria-label={image.alt}>
              <img src={image.src} alt={image.alt} draggable={false} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </CarouselViewport>
      <div data-m="gallery-bar">
        <CarouselPrevious aria-label="Previous photo">{"<"}</CarouselPrevious>
        <span data-m="counter">
          {pad(page)}/{pad(images.length)}
        </span>
        <CarouselNext aria-label="Next photo">{">"}</CarouselNext>
      </div>
    </Carousel>
  )
}

export { Gallery }
export type { GalleryImage, GalleryProps }
