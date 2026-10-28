/**
 * Honest dead-end states for the AR screens: loading, camera permission
 * denied, and devices that can't run the AR experience.
 */
import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { CameraOff, Smartphone, ScanLine } from 'lucide-react';
import { ARTopBar, ICON } from './ARChrome';
import { getShareableArUrl } from '../../services/ar/shareUrl';
import { getArBrowserHelp, getOpenInChromeUrl } from '../../services/ar/browserSupport';

interface FallbackAction {
  label: string;
  onClick: () => void;
}

interface FallbackShellProps {
  onClose: () => void;
  badge?: string | null;
  primary?: FallbackAction;
  secondary?: FallbackAction;
  children: React.ReactNode;
}

const FallbackShell: React.FC<FallbackShellProps> = ({ onClose, badge, primary, secondary, children }) => (
  <div className="arx arx-ar" role="dialog" aria-modal="true">
    <div className="arx-ar__backdrop" aria-hidden="true" />
    <ARTopBar onClose={onClose} badge={badge} />
    <div className="arx-fallback">
      {children}
      {(primary || secondary) && (
        <div className="arx-fallback__actions">
          {primary && (
            <button type="button" className="arx-cta arx-cta--light" onClick={primary.onClick}>
              {primary.label}
            </button>
          )}
          {secondary && (
            <button type="button" className="arx-link" onClick={secondary.onClick}>
              {secondary.label}
            </button>
          )}
        </div>
      )}
    </div>
  </div>
);

export const ARLoadingState: React.FC<{ label: string; onClose: () => void; badge?: string | null }> = ({ label, onClose, badge }) => (
  <FallbackShell onClose={onClose} badge={badge}>
    <span className="arx-spinner" aria-hidden="true" />
    <p role="status">{label}</p>
  </FallbackShell>
);

interface ARPermissionFallbackProps {
  onClose: () => void;
  onRetry: () => void;
  /** e.g. "Continue without camera" or "Enter measurements instead". */
  alternative?: FallbackAction;
  badge?: string | null;
}

export const ARPermissionFallback: React.FC<ARPermissionFallbackProps> = ({ onClose, onRetry, alternative, badge }) => (
  <FallbackShell onClose={onClose} badge={badge} primary={{ label: 'Try again', onClick: onRetry }} secondary={alternative}>
    <span className="arx-fallback__icon" aria-hidden="true">
      <CameraOff {...ICON} />
    </span>
    <h2>Camera access is off</h2>
    <p>
      To see this in your room, allow camera access for this site in your browser settings, then try again.
    </p>
  </FallbackShell>
);

export type UnsupportedReason = 'no-ar' | 'failed' | 'no-overlay' | 'needs-https';

const REASON_TEXT: Record<UnsupportedReason, string> = {
  'no-ar': "This browser can't place 3D models in your room. Open this page on a phone: Chrome on Android with Google Play Services for AR, or Safari on iPhone.",
  failed: "AR couldn't start. If you blocked camera access, allow it in your browser settings and try again.",
  'no-overlay': "This browser can start AR but can't show the on-screen controls the fit check needs. Try the latest Chrome on Android.",
  'needs-https':
    'AR and the camera only work on secure (https) pages, and this page was opened over plain http. Open the https link instead. For local testing, run npm run dev:mobile.',
};

interface ARUnsupportedDeviceFallbackProps {
  reason: UnsupportedReason;
  onClose: () => void;
  /** Shown as the main button, e.g. "Try the camera demo" / "Enter measurements". */
  primary?: FallbackAction;
  secondary?: FallbackAction;
  badge?: string | null;
}

const isDesktopPointer = () => typeof window !== 'undefined' && !window.matchMedia?.('(pointer: coarse)').matches;

/**
 * QR code that opens this product on a phone with AR ready to start. Warns
 * when the link can't work from a phone (localhost, or plain http).
 */
export const PhoneHandoff: React.FC<{ caption: string }> = ({ caption }) => {
  const share = getShareableArUrl();
  return (
    <>
      <div className="arx-fallback__qr">
        <QRCodeSVG value={share.url} size={128} level="M" aria-label="QR code to open this page on your phone" />
      </div>
      <p>{caption}</p>
      {share.unreachable && (
        <p className="arx-fallback__warn" role="note">
          This link points at localhost, which your phone can't open. Run <code>npm run dev:mobile</code> (HTTPS on your Wi-Fi
          network), or set VITE_PUBLIC_APP_URL to your deployed site.
        </p>
      )}
      {share.insecure && (
        <p className="arx-fallback__warn" role="note">
          This link isn't HTTPS, so phones will open it without AR or the camera. Use <code>npm run dev:mobile</code> or the
          deployed HTTPS site.
        </p>
      )}
    </>
  );
};

export const ARUnsupportedDeviceFallback: React.FC<ARUnsupportedDeviceFallbackProps> = ({ reason, onClose, primary, secondary, badge }) => {
  const help = getArBrowserHelp();
  const [copied, setCopied] = React.useState(false);
  // On a phone the generic text is replaced by what to do in THIS browser.
  const onPhone = help.isMobile && reason !== 'needs-https' && reason !== 'no-overlay';
  const link = typeof window !== 'undefined' ? window.location.href.replace(/([?&])ar=1&?/, '$1').replace(/[?&]$/, '') : '';
  const chromeUrl = help.platform === 'android' && help.needsDifferentBrowser ? getOpenInChromeUrl(link) : null;
  return (
    <FallbackShell onClose={onClose} badge={badge} primary={primary} secondary={secondary}>
      <span className="arx-fallback__icon" aria-hidden="true">
        <Smartphone {...ICON} />
      </span>
      <h2>{reason === 'failed' ? "AR didn't start" : "AR isn't available here"}</h2>
      <p>{onPhone ? help.message : REASON_TEXT[reason]}</p>
      {onPhone && help.needsDifferentBrowser && (
        <div className="arx-fallback__actions">
          <button
            type="button"
            className="arx-cta arx-cta--light"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
              } catch {
                /* clipboard blocked: the visible link below is selectable */
              }
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2500);
            }}
          >
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          {chromeUrl && (
            <a className="arx-cta arx-cta--light" href={chromeUrl} style={{ textDecoration: 'none' }}>
              Open in Chrome
            </a>
          )}
        </div>
      )}
      {isDesktopPointer() && reason !== 'failed' && <PhoneHandoff caption="Scan with your phone's camera. AR is ready to start when it opens." />}
    </FallbackShell>
  );
};

interface ARLaunchPromptProps {
  title: string;
  label: string;
  onLaunch: () => void;
  onDismiss: () => void;
  badge?: string | null;
}

/**
 * Shown when the page was opened from an AR QR code. Browsers only start AR
 * from a tap, so this is the one tap between scanning and the camera view.
 */
export const ARLaunchPrompt: React.FC<ARLaunchPromptProps> = ({ title, label, onLaunch, onDismiss, badge }) => (
  <FallbackShell onClose={onDismiss} badge={badge} primary={{ label, onClick: onLaunch }} secondary={{ label: 'View the product first', onClick: onDismiss }}>
    <span className="arx-fallback__icon" aria-hidden="true">
      <ScanLine {...ICON} />
    </span>
    <h2>{title}</h2>
    <p>Your camera will open. Point it at the floor where you want to look.</p>
  </FallbackShell>
);
