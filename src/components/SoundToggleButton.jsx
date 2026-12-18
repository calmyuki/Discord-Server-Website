import React, { memo } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import './SoundToggleButton.css';

/**
 * SoundToggleButton
 * Floating bottom-right audio controller for Mellow Cafe.
 * Supports click toggle, hover tooltip, live equalizer pulse, and 'M' keyboard shortcut.
 */
function SoundToggleButton({
  isMuted = false,
  isPlaying = false,
  onToggle,
}) {
  return (
    <div className="sound-toggle-wrapper">
      <button
        type="button"
        className={`sound-toggle-btn ${isMuted ? 'is-muted' : 'is-unmuted'} ${isPlaying && !isMuted ? 'is-active-sound' : ''}`}
        onClick={onToggle}
        aria-label={isMuted ? 'Unmute website audio (Hotkey: M)' : 'Mute website audio (Hotkey: M)'}
        title={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
      >
        {/* Ambient Neon Pulse Ring (Active when playing & unmuted) */}
        {!isMuted && isPlaying && <span className="sound-btn-pulse-ring" aria-hidden="true" />}
        
        {/* Glow backdrop layer */}
        <span className="sound-btn-glow" aria-hidden="true" />

        {/* Icon & Mini Equalizer Wave */}
        <div className="sound-btn-content">
          <div className="sound-icon-container">
            {isMuted ? (
              <VolumeX className="sound-icon icon-muted" size={19} strokeWidth={2.2} />
            ) : (
              <Volume2 className="sound-icon icon-active" size={19} strokeWidth={2.2} />
            )}
          </div>

          {/* Dynamic 3-Bar Mini Audio Visualizer */}
          {!isMuted ? (
            <div className={`sound-mini-eq ${isPlaying ? 'eq-playing' : 'eq-idle'}`} aria-hidden="true">
              <span className="eq-bar bar-1" />
              <span className="eq-bar bar-2" />
              <span className="eq-bar bar-3" />
            </div>
          ) : (
            <span className="sound-muted-badge" aria-hidden="true">OFF</span>
          )}
        </div>

        {/* Floating Tooltip */}
        <span className="sound-toggle-tooltip" role="tooltip">
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
          <kbd className="sound-kbd-hint">M</kbd>
        </span>
      </button>
    </div>
  );
}

export default memo(SoundToggleButton);
