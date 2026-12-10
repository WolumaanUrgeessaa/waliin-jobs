'use client';

import { useState, useRef } from 'react';
import Image from 'next/image';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faUpload, faCrop, faRotateRight } from '@fortawesome/free-solid-svg-icons';
import { Button } from '@/components/ui/Button';
import { toast } from '@/lib/toast';

interface PhotoUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
}

/**
 * Crop a region from the source image to a square canvas and export as JPEG.
 * Uses the crop-area position/size (relative to the displayed preview) and
 * scales to the original image dimensions before drawing.
 */
async function cropToSquare(
  file: File,
  crop: { x: number; y: number; size: number },
  rotation: number,
  outputSize: number,
): Promise<File> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = document.createElement('img');
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image for cropping'));
    el.src = URL.createObjectURL(file);
  });

  // The preview container is 300px tall with the image object-contain, so
  // we need the natural image dimensions to scale crop coords correctly.
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;
  const containerSize = 300; // matches the fixed height in the preview area

  // Calculate the displayed image size within the container (object-contain).
  const scale = Math.min(containerSize / naturalW, containerSize / naturalH);
  const displayW = naturalW * scale;
  const displayH = naturalH * scale;
  // Offset to centre the image within the container.
  const offsetX = (containerSize - displayW) / 2;
  const offsetY = (containerSize - displayH) / 2;

  // Translate crop coords from display space to natural image space.
  const sx = (crop.x - offsetX) / scale;
  const sy = (crop.y - offsetY) / scale;
  const sSize = crop.size / scale;

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Fill with white background (handles transparent PNGs → white JPEG).
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputSize, outputSize);

  // Apply rotation if needed (rotate around the crop centre).
  if (rotation % 360 !== 0) {
    ctx.save();
    ctx.translate(outputSize / 2, outputSize / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.translate(-outputSize / 2, -outputSize / 2);
  }

  ctx.drawImage(
    img,
    sx, sy, sSize, sSize, // source crop rectangle
    0, 0, outputSize, outputSize, // destination
  );

  if (rotation % 360 !== 0) {
    ctx.restore();
  }

  URL.revokeObjectURL(img.src);

  return new Promise<File>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not export cropped image'));
          return;
        }
        resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.85,
    );
  });
}

export function PhotoUploadModal({ open, onClose, onUpload }: PhotoUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [cropArea, setCropArea] = useState({ x: 0, y: 0, size: 200 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset state when the modal closes via key remounting (see parent usage).
  // Keep state changes out of effects to avoid cascading re-renders.
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      toast.error('Invalid file type', 'Please select a JPEG, PNG, or WebP image.');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File too large', 'Please select an image smaller than 5MB.');
      return;
    }

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
      if (!validTypes.includes(file.type)) {
        toast.error('Invalid file type', 'Please select a JPEG, PNG, or WebP image.');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error('File too large', 'Please select an image smaller than 5MB.');
        return;
      }
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Check if click is within crop area
    if (
      x >= cropArea.x && x <= cropArea.x + cropArea.size &&
      y >= cropArea.y && y <= cropArea.y + cropArea.size
    ) {
      setDragging(true);
      setDragStart({ x: x - cropArea.x, y: y - cropArea.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - dragStart.x;
    const y = e.clientY - rect.top - dragStart.y;
    
    // Keep crop area within bounds
    const maxX = rect.width - cropArea.size;
    const maxY = rect.height - cropArea.size;
    
    setCropArea({
      x: Math.max(0, Math.min(x, maxX)),
      y: Math.max(0, Math.min(y, maxY)),
      size: cropArea.size,
    });
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

  const rotateImage = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  const handleCropChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const size = parseInt(e.target.value);
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const maxX = rect.width - size;
      const maxY = rect.height - size;
      
      setCropArea({
        x: Math.max(0, Math.min(cropArea.x, maxX)),
        y: Math.max(0, Math.min(cropArea.y, maxY)),
        size,
      });
    }
  };

  const handleUpload = async () => {
    if (!selectedFile || !previewUrl) return;

    setLoading(true);
    try {
      // Crop the image using a canvas: load the original, draw only the
      // crop-region to a square canvas, then export as a JPEG Blob.
      const croppedFile = await cropToSquare(selectedFile, cropArea, rotation, 256);
      await onUpload(croppedFile);
      onClose();
    } catch (error) {
      toast.error('Upload failed', error instanceof Error ? error.message : 'Could not upload photo.');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onMouseUp={handleMouseUp}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-line bg-bg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-bold text-ink">Update profile photo</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
          >
            <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* File selection area */}
          {!previewUrl ? (
            <div
              ref={containerRef}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-line bg-surface/30 p-8"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
            >
              <div className="mb-4 rounded-full bg-brand/10 p-4">
                <FontAwesomeIcon icon={faUpload} className="h-8 w-8 text-brand" />
              </div>
              <p className="mb-2 text-sm font-medium text-ink">
                Drag & drop a photo here, or
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Browse files
              </Button>
              <p className="mt-4 text-xs text-muted text-center">
                Supported formats: JPEG, PNG, WebP<br />
                Maximum size: 5MB
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileSelect}
              />
            </div>
          ) : (
            /* Image preview and cropping area */
            <div className="space-y-4">
              <div
                ref={containerRef}
                className="relative rounded-xl border border-line bg-surface/30 overflow-hidden"
                style={{ height: '300px' }}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                {/* Image preview */}
                <Image
                  src={previewUrl}
                  alt="Preview"
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 100vw, 512px"
                  className="object-contain"
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transition: 'transform 0.2s',
                  }}
                />
                
                {/* Crop overlay */}
                <div className="absolute inset-0">
                  {/* Semi-transparent overlay */}
                  <div className="absolute inset-0 bg-black/40" />
                  
                  {/* Crop area (transparent window) */}
                  <div
                    className="absolute border-2 border-white shadow-lg"
                    style={{
                      left: `${cropArea.x}px`,
                      top: `${cropArea.y}px`,
                      width: `${cropArea.size}px`,
                      height: `${cropArea.size}px`,
                      cursor: dragging ? 'grabbing' : 'grab',
                    }}
                  />
                  
                  {/* Crop guidelines */}
                  <div
                    className="absolute border border-white/50"
                    style={{
                      left: `${cropArea.x + cropArea.size / 3}px`,
                      top: `${cropArea.y}px`,
                      width: '1px',
                      height: `${cropArea.size}px`,
                    }}
                  />
                  <div
                    className="absolute border border-white/50"
                    style={{
                      left: `${cropArea.x + (2 * cropArea.size) / 3}px`,
                      top: `${cropArea.y}px`,
                      width: '1px',
                      height: `${cropArea.size}px`,
                    }}
                  />
                  <div
                    className="absolute border border-white/50"
                    style={{
                      left: `${cropArea.x}px`,
                      top: `${cropArea.y + cropArea.size / 3}px`,
                      width: `${cropArea.size}px`,
                      height: '1px',
                    }}
                  />
                  <div
                    className="absolute border border-white/50"
                    style={{
                      left: `${cropArea.x}px`,
                      top: `${cropArea.y + (2 * cropArea.size) / 3}px`,
                      width: `${cropArea.size}px`,
                      height: '1px',
                    }}
                  />
                </div>
              </div>

              {/* Crop controls */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FontAwesomeIcon icon={faCrop} className="h-4 w-4 text-muted" />
                    <span className="text-sm font-medium text-ink">Crop size</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={rotateImage}
                      leftIcon={<FontAwesomeIcon icon={faRotateRight} className="h-3 w-3" />}
                    >
                      Rotate
                    </Button>
                    <span className="text-sm text-muted">{cropArea.size}px</span>
                  </div>
                </div>
                
                <input
                  type="range"
                  min="100"
                  max="300"
                  value={cropArea.size}
                  onChange={handleCropChange}
                  className="w-full h-2 bg-surface rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand"
                />
                
                <div className="flex justify-between text-xs text-muted">
                  <span>Small</span>
                  <span>Medium</span>
                  <span>Large</span>
                </div>
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              loading={loading}
              disabled={!selectedFile}
              onClick={handleUpload}
            >
              {previewUrl ? 'Update photo' : 'Select photo'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
