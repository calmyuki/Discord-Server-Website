import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  ShieldCheck, 
  ExternalLink,
  MessageSquare,
  Users,
  CheckCircle2,
  AlertCircle,
  LogIn,
  LogOut,
  RefreshCw,
  Clock,
  Send,
  HelpCircle,
  Radio,
  Headphones,
  MessagesSquare,
  Lock
} from 'lucide-react';
import {
  DISCORD_INVITE_URL,
  getStoredDiscordUser,
  getStoredDiscordToken,
  clearStoredDiscordUser,
  openDiscordOAuthPopup,
  extractHashToken,
  fetchDiscordUserProfile,
  checkGuildMembership,
  getStoredMembership
} from '../services/discordAuth';
import './StaffApplySection.css';

export default function StaffApplySection() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef(null);

  // Auth & Membership State
  const [linkedUser, setLinkedUser] = useState(() => getStoredDiscordUser());
  const [isLinking, setIsLinking] = useState(false);
  const [membership, setMembership] = useState(() => getStoredMembership());
  const [isCheckingMembership, setIsCheckingMembership] = useState(false);
  const [membershipError, setMembershipError] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    age: '',
    activityType: 'Chat', // 'Chat' | 'VC' | 'Both'
    activeTime: '15 - 25 hrs / week',
    hasExperience: 'No', // 'Yes' | 'No'
    experienceDetails: '',
    whyJoin: '',
    scenario: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [submittedDetails, setSubmittedDetails] = useState(null);

  // Observer for fade-in entrance
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }
    return () => observer.disconnect();
  }, []);

  // Handle OAuth hash token on return / redirect
  useEffect(() => {
    const tokenData = extractHashToken();
    if (tokenData && tokenData.accessToken) {
      setIsLinking(true);
      fetchDiscordUserProfile(tokenData.accessToken, tokenData.tokenType)
        .then((profile) => {
          setLinkedUser(profile);
          setIsLinking(false);
          verifyMembership(profile.id);
        })
        .catch((err) => {
          console.error('[OAuth] Failed to fetch profile from token:', err);
          setIsLinking(false);
          setMembershipError('Could not retrieve Discord profile. Please try linking again.');
        });
    }
  }, []);

  // When a linked user is loaded or changed, verify their server membership if not already cached
  const verifyMembership = async (userId) => {
    if (!userId) return;
    setIsCheckingMembership(true);
    setMembershipError('');
    setSubmitError('');

    try {
      const res = await checkGuildMembership(userId);
      if (res.isMember === true) {
        setMembership({ isMember: true, member: res.member });
        setMembershipError('');
      } else if (res.isMember === false) {
        setMembership({ isMember: false });
        setMembershipError('');
      } else {
        setMembership(null);
        setMembershipError(res.error || 'Verification server could not be reached. Please click Retry.');
      }
    } catch (err) {
      setMembership(null);
      setMembershipError('Could not connect to the bot verification service. Please try again.');
    } finally {
      setIsCheckingMembership(false);
    }
  };

  // Initial check on mount if user is already saved in localStorage
  useEffect(() => {
    if (linkedUser?.id) {
      verifyMembership(linkedUser.id);

      // Check 1 ID = 1 Ticket status
      const locallyApplied = localStorage.getItem(`mellow_applied_${linkedUser.id}`);
      if (locallyApplied === 'true') {
        setAlreadyApplied(true);
      }

      fetch(`/api/apply?action=check_status&userId=${linkedUser.id}`)
        .then((res) => res.json())
        .then((data) => {
          if (data && data.alreadyApplied) {
            setAlreadyApplied(true);
            localStorage.setItem(`mellow_applied_${linkedUser.id}`, 'true');
          }
        })
        .catch(() => {});
    } else {
      setAlreadyApplied(false);
    }
  }, [linkedUser?.id]);

  // Connect Discord OAuth
  const handleLinkDiscord = () => {
    setIsLinking(true);
    setMembershipError('');
    setSubmitError('');

    openDiscordOAuthPopup(
      (profile) => {
        setLinkedUser(profile);
        setIsLinking(false);
        verifyMembership(profile.id);
      },
      (err) => {
        console.error('[OAuth] Popup failed:', err);
        setIsLinking(false);
        setMembershipError('Failed to authorize with Discord. Please ensure popups are allowed or try again.');
      }
    );
  };

  // Switch / Unlink Discord Account
  const handleUnlinkDiscord = () => {
    clearStoredDiscordUser();
    setLinkedUser(null);
    setMembership(null);
    setMembershipError('');
    setSubmitError('');
    setSubmitSuccess(false);
    setAlreadyApplied(false);
  };

  // Re-check membership manually (e.g. after user joins server)
  const handleRecheckMembership = () => {
    if (linkedUser?.id) {
      verifyMembership(linkedUser.id);
    }
  };

  // Input change handler
  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (submitError) setSubmitError('');
  };

  // Form submission handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!linkedUser) {
      setSubmitError('Please link your Discord account first.');
      return;
    }

    if (!membership?.isMember) {
      setSubmitError('You must be a member of the Mellow Café Discord server to apply.');
      return;
    }

    if (!formData.age.trim()) {
      setSubmitError('Please enter your age or eligibility.');
      return;
    }

    if (!formData.activeTime.trim()) {
      setSubmitError('Please specify how much time you can be active.');
      return;
    }

    if (formData.hasExperience === 'Yes' && !formData.experienceDetails.trim()) {
      setSubmitError('Please briefly mention your prior moderation experience.');
      return;
    }

    if (!formData.whyJoin.trim() || formData.whyJoin.trim().length < 15) {
      setSubmitError('Please share why you want to join Mellow Café staff (at least 15 characters).');
      return;
    }

    if (!formData.scenario.trim() || formData.scenario.trim().length < 15) {
      setSubmitError('Please answer the scenario question (at least 15 characters).');
      return;
    }

    setIsSubmitting(true);

    try {
      const discordToken = getStoredDiscordToken();
      const res = await fetch('/api/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(discordToken ? { 'Authorization': `Bearer ${discordToken}` } : {}),
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({
          userId: linkedUser.id,
          username: linkedUser.username,
          avatar: linkedUser.avatar,
          age: formData.age.trim(),
          activityType: formData.activityType,
          activeTime: formData.activeTime.trim(),
          hasExperience: formData.hasExperience,
          experienceDetails: formData.experienceDetails.trim(),
          whyJoin: formData.whyJoin.trim(),
          scenario: formData.scenario.trim()
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setSubmitSuccess(true);
        setAlreadyApplied(true);
        localStorage.setItem(`mellow_applied_${linkedUser.id}`, 'true');
        setSubmittedDetails({
          username: linkedUser.username,
          userId: linkedUser.id,
          activityType: formData.activityType,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });
      } else {
        if (data.notMember) {
          setMembership({ isMember: false });
          setMembershipError('Server verification failed: you are not in the Mellow Café Discord server.');
        }
        if (data.alreadyApplied) {
          setAlreadyApplied(true);
          localStorage.setItem(`mellow_applied_${linkedUser.id}`, 'true');
        }
        setSubmitError(data.error || 'Failed to submit application. Please try again.');
      }
    } catch (err) {
      console.error('[Apply] Submission error:', err);
      setSubmitError('A network error occurred while submitting. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const AVAILABILITY_PRESETS = [
    '10 - 15 hrs / week',
    '15 - 25 hrs / week',
    '25 - 35 hrs / week',
    '35+ hrs / week'
  ];

  return (
    <section 
      id="apply" 
      ref={sectionRef} 
      className={`minimal-apply-section ${isVisible ? 'is-visible' : ''}`}
      aria-label="Staff Application Section"
    >
      <div className="minimal-apply-box">
        {/* Header */}
        <div className="minimal-header">
          <span className="minimal-badge">
            <ShieldCheck size={12} className="minimal-sparkle" />
            <span>STAFF RECRUITMENT • APPLICATION DESK</span>
          </span>
          <h2 className="minimal-title">
            Staff Application <span className="minimal-title-accent">Desk</span>
          </h2>
          <p className="minimal-desc">
            Join the Mellow Café moderation &amp; event host team. Link your Discord account to verify server membership and submit your application.
          </p>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            SCENARIO 1: APPLICATION SUBMITTED SUCCESSFULLY
            ───────────────────────────────────────────────────────────── */}
        {submitSuccess ? (
          <div className="minimal-success-card">
            <div className="success-icon-bubble">
              <CheckCircle2 size={32} className="success-icon" />
            </div>
            <h3 className="success-title">Application Delivered!</h3>
            <p className="success-text">
              Your staff application has been delivered directly to the Discord review desk in <strong>#web-tickets</strong>.
            </p>

            <div className="success-meta-row">
              <div className="meta-item">
                <span className="meta-label">Discord Applicant:</span>
                <span className="meta-val">@{submittedDetails?.username}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Applying Position:</span>
                <span className="meta-val">{submittedDetails?.activityType} Moderator</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Submission Time:</span>
                <span className="meta-val">{submittedDetails?.timestamp}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">Review Desk:</span>
                <span className="meta-val channel-pill">#web-tickets</span>
              </div>
            </div>

            <div className="success-instructions">
              <p>
                💡 <strong>What's Next?</strong> Our Management &amp; Ownz team will review your application on Discord. Please keep your Discord Direct Messages (DMs) open for updates!
              </p>
            </div>

            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="apply-soon-btn-discord"
              style={{ marginTop: '8px' }}
            >
              <MessageSquare size={16} />
              <span>Open Mellow Café Discord</span>
              <ExternalLink size={14} />
            </a>
          </div>
        ) : (
          /* ─────────────────────────────────────────────────────────────
              SCENARIO 2: MAIN APPLICATION WORKFLOW
              ───────────────────────────────────────────────────────────── */
          <div className="minimal-form">
            {/* ─── INTERACTIVE PROGRESS STEPPER TRACK ─── */}
            <div className="apply-stepper-track" aria-label="Application Progress">
              <div className={`stepper-step ${linkedUser ? 'is-complete' : 'is-current'}`}>
                <span className="stepper-idx">01</span>
                <span className="stepper-title">Discord Identity</span>
              </div>
              <div className="stepper-divider" />
              <div className={`stepper-step ${membership?.isMember ? 'is-complete' : linkedUser ? 'is-current' : 'is-pending'}`}>
                <span className="stepper-idx">02</span>
                <span className="stepper-title">Server Member</span>
              </div>
              <div className="stepper-divider" />
              <div className={`stepper-step ${linkedUser && membership?.isMember ? 'is-current' : 'is-pending'}`}>
                <span className="stepper-idx">03</span>
                <span className="stepper-title">Application Desk</span>
              </div>
            </div>

            {/* ─── STEP 1: LINK DISCORD ACCOUNT ─── */}
            <div className="form-step-block">
              <div className="step-badge-row">
                <span className="step-number-tag">01 /</span>
                <span className="step-title-text">Link Discord Account</span>
              </div>

              {!linkedUser ? (
                /* Unlinked View: Connect button */
                <div className="discord-connect-shell">
                  <p className="discord-connect-desc">
                    To apply, please link the Discord account you use in Mellow Café. Our bot will verify your server membership automatically.
                  </p>

                  <button
                    type="button"
                    onClick={handleLinkDiscord}
                    disabled={isLinking}
                    className="discord-connect-btn"
                    id="connect-discord-btn"
                  >
                    {isLinking ? (
                      <span className="btn-loading">
                        <span className="spinner-circle" />
                        <span>Connecting to Discord...</span>
                      </span>
                    ) : (
                      <>
                        <LogIn size={16} />
                        <span>Link Discord Account</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                /* Linked View: User Card */
                <div className="discord-linked-profile-card">
                  <div className="discord-profile-left">
                    <img
                      src={linkedUser.avatarUrl || 'https://cdn.discordapp.com/embed/avatars/0.png'}
                      alt={linkedUser.username}
                      className="discord-profile-avatar"
                    />
                    <div className="discord-profile-details">
                      <div className="discord-profile-name-row">
                        <span className="discord-profile-display-name">
                          {linkedUser.globalName || linkedUser.username}
                        </span>
                        {membership?.isMember && (
                          <span className="discord-verified-chip">
                            <CheckCircle2 size={12} />
                            <span>In Server</span>
                          </span>
                        )}
                      </div>
                      <span className="discord-profile-username-tag">
                        @{linkedUser.username}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleUnlinkDiscord}
                    className="discord-unlink-btn"
                    title="Switch to a different Discord account"
                  >
                    <LogOut size={13} />
                    <span>Switch account</span>
                  </button>
                </div>
              )}
            </div>

            {/* ─── STEP 2: BOT SERVER MEMBERSHIP STATUS ─── */}
            {linkedUser && (
              <div className="form-step-block">
                <div className="step-badge-row">
                  <span className="step-number-tag">02 /</span>
                  <span className="step-title-text">Server Membership Check</span>
                </div>

                {isCheckingMembership ? (
                  /* Loading Spinner while bot checks server */
                  <div className="membership-checking-banner">
                    <span className="spinner-circle pink" />
                    <span>Bot is verifying Mellow Café server membership...</span>
                  </div>
                ) : membershipError ? (
                  /* VERIFICATION SERVICE NOTICE (Inconclusive or temporary connection issue) */
                  <div className="membership-warning-card is-error-state">
                    <div className="warning-card-header">
                      <AlertCircle size={20} className="warning-alert-icon" />
                      <div className="warning-card-title-wrap">
                        <span className="warning-card-title">Verification Notice</span>
                        <span className="warning-card-sub">{membershipError}</span>
                      </div>
                    </div>
                    <div className="warning-card-actions">
                      <button
                        type="button"
                        onClick={handleRecheckMembership}
                        disabled={isCheckingMembership}
                        className="recheck-membership-btn"
                      >
                        <RefreshCw size={14} className={isCheckingMembership ? 'spin-icon' : ''} />
                        <span>Retry Verification</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleUnlinkDiscord}
                        className="recheck-membership-btn switch-acc-btn"
                      >
                        <LogOut size={13} />
                        <span>Switch Discord Account</span>
                      </button>
                    </div>
                  </div>
                ) : !membership?.isMember ? (
                  /* DEFINITIVELY NOT IN SERVER WARNING */
                  <div className="membership-warning-card">
                    <div className="warning-card-header">
                      <AlertCircle size={20} className="warning-alert-icon" />
                      <div className="warning-card-title-wrap">
                        <span className="warning-card-title">Server Membership Required</span>
                        <span className="warning-card-sub">
                          Our bot checked and did not find <strong>@{linkedUser.username}</strong> <span style={{ opacity: 0.6, fontSize: '0.85em' }}>(ID: {linkedUser.id})</span> in the Mellow Café server.
                        </span>
                      </div>
                    </div>

                    <p className="warning-card-body">
                      You must be an active member of our Discord server to apply for staff. If you are already in Mellow Café on a different Discord account, click <strong>"Switch Account"</strong> below.
                    </p>

                    <div className="warning-card-actions">
                      <a
                        href={DISCORD_INVITE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="join-discord-btn"
                      >
                        <MessageSquare size={15} />
                        <span>Join Mellow Café Discord</span>
                        <ExternalLink size={13} />
                      </a>

                      <button
                        type="button"
                        onClick={handleRecheckMembership}
                        disabled={isCheckingMembership}
                        className="recheck-membership-btn"
                      >
                        <RefreshCw size={14} className={isCheckingMembership ? 'spin-icon' : ''} />
                        <span>Re-check Membership</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleUnlinkDiscord}
                        className="recheck-membership-btn switch-acc-btn"
                      >
                        <LogOut size={13} />
                        <span>Switch Account</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* VERIFIED SERVER MEMBER BADGE */
                  <div className="membership-verified-card">
                    <div className="membership-verified-left">
                      <div className="verified-icon-circle">
                        <ShieldCheck size={20} />
                      </div>
                      <div className="verified-text-wrap">
                        <span className="verified-headline">Verified Mellow Café Member</span>
                        <span className="verified-subtext">
                          {membership.member?.joinedAt ? (
                            <>Member since {new Date(membership.member.joinedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</>
                          ) : (
                            'Active Guild Member'
                          )}
                        </span>
                      </div>
                    </div>
                    <span className="verified-status-tag">
                      <CheckCircle2 size={13} />
                      <span>Verified by Bot</span>
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* ─── STEP 3: STAFF APPLICATION FORM (UNLOCKED UPON VERIFICATION) ─── */}
            {linkedUser && membership?.isMember && (
              <form onSubmit={handleSubmit} className="form-step-block form-fields-container">
                <div className="step-badge-row">
                  <span className="step-number-tag">03 /</span>
                  <span className="step-title-text">Application Details</span>
                </div>

                {/* Question: Position / Focus */}
                <div className="minimal-group">
                  <label className="minimal-label">
                    Primary Position / Focus <span className="req">*</span>
                  </label>
                  <div className="activity-triple">
                    <button
                      type="button"
                      className={`activity-pill ${formData.activityType === 'Chat' ? 'active' : ''}`}
                      onClick={() => handleInputChange('activityType', 'Chat')}
                    >
                      <MessagesSquare size={15} className="pill-icon" />
                      <span>Chat Moderator</span>
                    </button>
                    <button
                      type="button"
                      className={`activity-pill ${formData.activityType === 'VC' ? 'active' : ''}`}
                      onClick={() => handleInputChange('activityType', 'VC')}
                    >
                      <Headphones size={15} className="pill-icon" />
                      <span>Voice Host</span>
                    </button>
                    <button
                      type="button"
                      className={`activity-pill ${formData.activityType === 'Both' ? 'active' : ''}`}
                      onClick={() => handleInputChange('activityType', 'Both')}
                    >
                      <Radio size={15} className="pill-icon" />
                      <span>Both (Chat &amp; VC)</span>
                    </button>
                  </div>
                </div>

                {/* Question: Age / Eligibility */}
                <div className="minimal-group">
                  <label className="minimal-label" htmlFor="applicant-age">
                    Age / Eligibility <span className="req">*</span>
                  </label>
                  <input
                    id="applicant-age"
                    type="text"
                    className="minimal-input"
                    placeholder="e.g. 16, 17, 18+"
                    value={formData.age}
                    onChange={(e) => handleInputChange('age', e.target.value)}
                    maxLength={20}
                    required
                  />
                  <span className="field-hint-text">Minimum age guideline: 15+</span>
                </div>

                {/* Question: Weekly Active Availability */}
                <div className="minimal-group">
                  <label className="minimal-label">
                    Weekly Active Availability <span className="req">*</span>
                  </label>
                  <div className="chips-row">
                    {AVAILABILITY_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={`chip-btn ${formData.activeTime === preset ? 'active' : ''}`}
                        onClick={() => handleInputChange('activeTime', preset)}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    className="minimal-input sub-input"
                    placeholder="Or enter custom availability (e.g. 3-4 hours daily after 6 PM)"
                    value={formData.activeTime}
                    onChange={(e) => handleInputChange('activeTime', e.target.value)}
                    maxLength={80}
                  />
                </div>

                {/* Question: Prior Staff / Moderation Experience */}
                <div className="minimal-group">
                  <label className="minimal-label">
                    Prior Staff / Moderation Experience <span className="req">*</span>
                  </label>
                  <div className="toggle-pair">
                    <button
                      type="button"
                      className={`toggle-pill ${formData.hasExperience === 'No' ? 'active' : ''}`}
                      onClick={() => handleInputChange('hasExperience', 'No')}
                    >
                      No Prior Experience
                    </button>
                    <button
                      type="button"
                      className={`toggle-pill ${formData.hasExperience === 'Yes' ? 'active' : ''}`}
                      onClick={() => handleInputChange('hasExperience', 'Yes')}
                    >
                      Yes, I Have Experience
                    </button>
                  </div>

                  {formData.hasExperience === 'Yes' && (
                    <div className="exp-details-slide">
                      <textarea
                        className="minimal-textarea"
                        placeholder="Describe your previous experience (server size, roles held, bot commands familiar with)..."
                        value={formData.experienceDetails}
                        onChange={(e) => handleInputChange('experienceDetails', e.target.value)}
                        maxLength={400}
                        rows={3}
                      />
                    </div>
                  )}
                </div>

                {/* Question: Why do you want to join? */}
                <div className="minimal-group">
                  <label className="minimal-label" htmlFor="applicant-why">
                    Why do you want to join Mellow Café Staff? <span className="req">*</span>
                  </label>
                  <textarea
                    id="applicant-why"
                    className="minimal-textarea"
                    placeholder="Tell us what draws you to our community, your strengths, and how you can contribute to keeping our vibe chill and safe..."
                    value={formData.whyJoin}
                    onChange={(e) => handleInputChange('whyJoin', e.target.value)}
                    maxLength={1000}
                    rows={4}
                    required
                  />
                  <div className="char-counter">
                    {formData.whyJoin.length}/1000 characters
                  </div>
                </div>

                {/* Question: Scenario / Conflict Resolution */}
                <div className="minimal-group">
                  <label className="minimal-label" htmlFor="applicant-scenario">
                    Moderation Scenario <span className="req">*</span>
                  </label>
                  <span className="field-hint-text scenario-prompt">
                    "Two members begin a heated argument in chat using offensive remarks, while someone joins Voice Chat playing loud audio/trolling. How do you handle both situations step-by-step?"
                  </span>
                  <textarea
                    id="applicant-scenario"
                    className="minimal-textarea"
                    placeholder="Explain your approach, actions taken, and how you de-escalate without creating more drama..."
                    value={formData.scenario}
                    onChange={(e) => handleInputChange('scenario', e.target.value)}
                    maxLength={1000}
                    rows={4}
                    required
                  />
                  <div className="char-counter">
                    {formData.scenario.length}/1000 characters
                  </div>
                </div>

                {/* Error Banner */}
                {submitError && (
                  <div className="minimal-error-box">
                    <AlertCircle size={16} className="error-icon" />
                    <div className="error-content">
                      <span>{submitError}</span>
                    </div>
                  </div>
                )}

                {/* Security Note */}
                <div className="minimal-security-note">
                  <Lock size={13} className="sec-lock" />
                  <span>
                    Direct Discord Webhook integration. Submissions are reviewed exclusively by Mellow Café Management.
                  </span>
                </div>

                {/* 1 ID = 1 Ticket Notice */}
                {alreadyApplied && (
                  <div className="minimal-error-box" style={{ borderColor: 'rgba(234, 179, 8, 0.4)', background: 'rgba(234, 179, 8, 0.05)', marginBottom: '1rem' }}>
                    <ShieldCheck size={16} className="error-icon" style={{ color: '#eab308' }} />
                    <div className="error-content">
                      <span style={{ color: '#fef08a' }}>
                        <strong>1 ID = 1 Ticket Enforced:</strong> An application has already been submitted for this Discord account. Management is reviewing your ticket. You cannot create another ticket.
                      </span>
                    </div>
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting || alreadyApplied}
                  className="minimal-submit-btn"
                  id="submit-staff-btn"
                  style={alreadyApplied ? { opacity: 0.6, cursor: 'not-allowed' } : {}}
                >
                  {isSubmitting ? (
                    <span className="btn-loading">
                      <span className="spinner-circle" />
                      <span>Delivering to Review Desk...</span>
                    </span>
                  ) : alreadyApplied ? (
                    <span>🔒 1 ID = 1 Ticket • Application Submitted</span>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Submit Staff Application</span>
                    </>
                  )}
                </button>
              </form>
            )}

            {/* General Membership Error Banner (if error before form unlocks) */}
            {membershipError && !membership?.isMember && !linkedUser && (
              <div className="minimal-error-box">
                <AlertCircle size={16} className="error-icon" />
                <div className="error-content">
                  <span>{membershipError}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
