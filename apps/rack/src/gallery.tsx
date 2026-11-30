"use client"

import { pad2 } from "./format"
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

function Gallery({ label, images }: GalleryProps) {
  const [page, setPage] = useState(1)
  const first = images[0]
  if (!first) return null
  if (images.length === 1) return <img src={first.src} alt={first.alt} draggable={false} />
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
          {pad2(page)}/{pad2(images.length)}
        </output>
        <CarouselNext aria-label="Next photo">{">"}</CarouselNext>
      </nav>
    </Carousel>
  )
}

export { Gallery }
