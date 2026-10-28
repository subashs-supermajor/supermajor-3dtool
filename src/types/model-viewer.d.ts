import React from 'react';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      'model-viewer': React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          alt?: string;
          poster?: string;
          loading?: 'auto' | 'lazy' | 'eager';
          reveal?: 'auto' | 'manual';
          exposure?: number | string;
          'shadow-intensity'?: number | string;
          'shadow-softness'?: number | string;
          'camera-controls'?: boolean;
          'touch-action'?: string;
          'camera-orbit'?: string;
          'camera-target'?: string;
          'field-of-view'?: string;
          'min-field-of-view'?: string;
          'max-field-of-view'?: string;
          'max-camera-orbit'?: string;
          'min-camera-orbit'?: string;
          'environment-image'?: string;
          'interaction-prompt'?: string;
          'interpolation-decay'?: number | string;
          'orbit-sensitivity'?: number | string;
          'zoom-sensitivity'?: number | string;
          'pan-sensitivity'?: number | string;
          'tone-mapping'?: string;
          'auto-rotate-delay'?: number | string;
          'rotation-per-second'?: string;
          'auto-rotate'?: boolean | string;
          'disable-zoom'?: boolean;
          'disable-pan'?: boolean | string;
          'disable-tap'?: boolean;
          orientation?: string;
          ar?: boolean;
          'ar-modes'?: string;
          'ar-scale'?: string;
          'ar-placement'?: string;
          scale?: string;
          bounds?: string;
          slot?: string;
          'data-position'?: string;
          'data-normal'?: string;
          'data-visibility-attribute'?: string;
          [key: string]: any;
        },
        HTMLElement
      >;
    }
  }
}
