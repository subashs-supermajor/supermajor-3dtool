import React from 'react';
import { checkPasswordStrength } from '../../services/crypto/security';
import { CheckCircleIcon } from '../icons';

interface PasswordStrengthProps {
  password: string;
}

export const PasswordStrength: React.FC<PasswordStrengthProps> = ({ password }) => {
  if (!password) return null;

  const strength = checkPasswordStrength(password);

  return (
    <div className="pw-strength-container" aria-live="polite">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--ink-2)' }}>Password Strength:</span>
        <span style={{ fontWeight: 600, color: strength.color }}>{strength.label}</span>
      </div>

      <div className="pw-strength-bar">
        <div
          className="pw-strength-fill"
          style={{ width: `${strength.score}%`, backgroundColor: strength.color }}
        />
      </div>

      <div className="pw-checklist">
        <div className={`pw-check-item ${strength.hasMinLength ? 'passed' : ''}`}>
          <CheckCircleIcon size={12} />
          <span>8+ characters</span>
        </div>
        <div className={`pw-check-item ${strength.hasUppercase ? 'passed' : ''}`}>
          <CheckCircleIcon size={12} />
          <span>Uppercase letter</span>
        </div>
        <div className={`pw-check-item ${strength.hasLowercase ? 'passed' : ''}`}>
          <CheckCircleIcon size={12} />
          <span>Lowercase letter</span>
        </div>
        <div className={`pw-check-item ${strength.hasNumber ? 'passed' : ''}`}>
          <CheckCircleIcon size={12} />
          <span>At least 1 number</span>
        </div>
        <div className={`pw-check-item ${strength.hasSpecialChar ? 'passed' : ''}`}>
          <CheckCircleIcon size={12} />
          <span>Special symbol</span>
        </div>
      </div>
    </div>
  );
};
