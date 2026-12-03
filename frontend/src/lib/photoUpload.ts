import { adminApi } from './adminApi';
import { toast } from '@/lib/toast';

/**
 * Upload a profile photo
 */
export async function uploadProfilePhoto(file: File): Promise<{ photoUrl: string }> {
  const formData = new FormData();
  formData.append('photo', file);

  return adminApi.put<{ photoUrl: string }>(
    '/api/v1/admin/auth/me/photo',
    formData,
  );
}

/**
 * Crop an image using canvas
 */
export function cropImage(
  image: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  rotation: number = 0
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      reject(new Error('Canvas context not available'));
      return;
    }
    
    // Set canvas size
    canvas.width = size;
    canvas.height = size;
    
    try {
      // Apply rotation if needed
      if (rotation !== 0) {
        ctx.save();
        
        // Move to center of crop area
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
      }
      
      // Draw cropped image
      ctx.drawImage(
        image,
        x, y, size, size, // source crop
        0, 0, size, size  // destination
      );
      
      if (rotation !== 0) {
        ctx.restore();
      }
      
      // Convert to blob
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to create image blob'));
        }
      }, 'image/jpeg', 0.85);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Create a blob URL for preview
 */
export function createPreviewUrl(file: File): string {
  return URL.createObjectURL(file);
}

/**
 * Revoke a preview URL to prevent memory leaks
 */
export function revokePreviewUrl(url: string): void {
  URL.revokeObjectURL(url);
}

/**
 * Validate image file
 */
export function validateImageFile(file: File): { valid: boolean; message?: string } {
  // Check file type
  const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!validTypes.includes(file.type)) {
    return {
      valid: false,
      message: 'Please select a JPEG, PNG, or WebP image.',
    };
  }
  
  // Check file size (max 5MB)
  if (file.size > 5 * 1024 * 1024) {
    return {
      valid: false,
      message: 'Please select an image smaller than 5MB.',
    };
  }
  
  return { valid: true };
}

/**
 * Handle photo upload with preview and validation
 */
export async function handlePhotoUpload(
  file: File,
  onUpload: (file: File) => Promise<void>
): Promise<void> {
  // Validate file
  const validation = validateImageFile(file);
  if (!validation.valid) {
    toast.error('Invalid file', validation.message);
    throw new Error(validation.message);
  }
  
  try {
    await onUpload(file);
  } catch (error) {
    throw error;
  }
}