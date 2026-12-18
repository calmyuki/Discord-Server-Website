import React, { useState } from 'react';
import './FlipCard.css';

export default function FlipCard({
  frontContent,
  backContent,
  width = 300,
  height = 200,
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <div
      className="fc-scene"
      style={{ width, height }}
      onClick={() => setFlipped((f) => !f)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && setFlipped((f) => !f)}
      aria-label="Flip card"
    >
      <div className={`fc-card${flipped ? ' fc-card--flipped' : ''}`}>
        {/* FRONT (Black) */}
        <div className="fc-face fc-face--front">
          {frontContent ?? (
            <img src="/owner1.png?v=2" alt="Owner Front" className="fc-image" />
          )}
        </div>

        {/* BACK (White) */}
        <div className="fc-face fc-face--back">
           {backContent ?? (
             <img src="/owner2.png?v=2" alt="Owner Back" className="fc-image" />
           )}
        </div>
      </div>
    </div>
  );
}
