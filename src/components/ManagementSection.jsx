import React, { useState, useMemo, useCallback } from 'react';
import { Crown, ShieldCheck, Users, Cake, Sparkles } from 'lucide-react';
import { useDiscordTeam } from '../hooks/useDiscordTeam';
import { ROLE_IDS, hasRole, MANAGEMENT_MEMBERS, normalizeMemberPresence } from '../services/discordPresenceService';
import LiveActivityCard from './LiveActivityCard';
import './ManagementSection.css';

/* ─── RPC Category & Meta Resolver ─── */
function getActivityMeta(activity) {
  if (!activity) return null;

  const isSpotify = activity.isSpotify || activity.name === 'Spotify';
  const nameLower = (activity.name || '').toLowerCase();

  if (isSpotify) {
    return {
      type: 'spotify',
      category: 'Playing Song',
      badge: 'LISTENING TO SPOTIFY',
      title: activity.details || 'Listening to music',
      details: activity.state ? `by ${activity.state}` : 'Spotify Track',
      state: activity.name || 'Spotify',
      image: activity.icon || 'https://cdn.simpleicons.org/spotify/1DB954',
      isSpotify: true
    };
  }

  // Minecraft detection
  if (nameLower.includes('minecraft')) {
    return {
      type: 'minecraft',
      category: 'Playing Minecraft',
      badge: 'PLAYING MINECRAFT',
      title: 'Minecraft',
      details: activity.details || 'Playing Minecraft',
      state: activity.state || 'Survival Mode',
      image: activity.icon || '/minecraft.png',
      isSpotify: false
    };
  }

  // Visual Studio Code / Coding detection
  const isCoding = nameLower.includes('visual studio code') ||
                   nameLower.includes('code') ||
                   nameLower.includes('sublime') ||
                   nameLower.includes('intellij') ||
                   nameLower.includes('pycharm') ||
                   nameLower.includes('cursor') ||
                   nameLower.includes('vim') ||
                   nameLower.includes('webstorm');

  if (isCoding) {
    return {
      type: 'code',
      category: 'Coding',
      badge: 'VISUAL STUDIO CODE',
      title: 'Visual Studio Code',
      details: activity.details || 'Writing Code',
      state: activity.state || 'Workspace',
      image: activity.icon || 'https://cdn.jsdelivr.net/gh/devicons/devicon/icons/vscode/vscode-original.svg',
      isSpotify: false
    };
  }

  // Roblox detection
  if (nameLower.includes('roblox')) {
    return {
      type: 'roblox',
      category: 'Playing Roblox',
      badge: 'PLAYING ROBLOX',
      title: activity.details || 'Roblox',
      details: activity.state || 'In-game Experience',
      state: 'Roblox Player',
      image: activity.icon || 'https://cdn.simpleicons.org/roblox/E2231A',
      isSpotify: false
    };
  }

  // Generic Game
  return {
    type: 'game',
    category: `Playing ${activity.name}`,
    badge: `PLAYING ${activity.name.toUpperCase()}`,
    title: activity.name,
    details: activity.details || 'In-Game',
    state: activity.state || '',
    image: activity.icon,
    isSpotify: false
  };
}

export default function ManagementSection() {
  const { members } = useDiscordTeam();
  const [filter, setFilter] = useState('all'); // 'all' | 'ownz' | 'management' | 'staffs' | 'birthday'

  // Bulletproof safety: Always guarantee member cards even during background profile updates
  const safeMembers = useMemo(() => {
    return (members && members.length > 0)
      ? members
      : MANAGEMENT_MEMBERS.map(m => normalizeMemberPresence(m, null));
  }, [members]);

  // Filter members by specific role IDs
  const birthdayMembers = useMemo(() => safeMembers.filter(m => hasRole(m, ROLE_IDS.BIRTHDAY)), [safeMembers]);
  const ownzMembers = useMemo(() => safeMembers.filter(m => hasRole(m, ROLE_IDS.OWNZ)), [safeMembers]);
  const managementMembers = useMemo(() => safeMembers.filter(m => hasRole(m, ROLE_IDS.MANAGEMENT)), [safeMembers]);
  const staffsMembers = useMemo(() => safeMembers.filter(m => hasRole(m, ROLE_IDS.STAFFS)), [safeMembers]);
  const allLeadershipMembers = useMemo(() => safeMembers.filter(m => 
    hasRole(m, ROLE_IDS.OWNZ) || 
    hasRole(m, ROLE_IDS.MANAGEMENT) || 
    hasRole(m, ROLE_IDS.STAFFS) || 
    hasRole(m, ROLE_IDS.BIRTHDAY)
  ), [safeMembers]);

  // Strict role display - zero fake fallback injection
  const displayOwnz = ownzMembers;
  const displayManagement = managementMembers;
  const displayStaffs = staffsMembers;
  const displayLeadership = allLeadershipMembers;

  // Sort helper: Place any member with birthday role on top of everyone
  const sortByBirthday = useCallback((list) => {
    return [...list].sort((a, b) => {
      const aB = hasRole(a, ROLE_IDS.BIRTHDAY);
      const bB = hasRole(b, ROLE_IDS.BIRTHDAY);
      if (aB && !bB) return -1;
      if (!aB && bB) return 1;
      return 0;
    });
  }, []);

  const sortedOwnz = useMemo(() => sortByBirthday(displayOwnz), [displayOwnz, sortByBirthday]);
  const sortedManagement = useMemo(() => sortByBirthday(displayManagement), [displayManagement, sortByBirthday]);
  const sortedStaffs = useMemo(() => sortByBirthday(displayStaffs), [displayStaffs, sortByBirthday]);

  const renderMemberCard = useCallback((member, prefix = 'mgmt') => {
    const meta = getActivityMeta(member.activity);
    const banner = (member.bannerUrl !== undefined)
      ? member.bannerUrl
      : (member.defaultBanner || null);
    const bannerColor = member.bannerColor || '#111218';
    const isBirthday = hasRole(member, ROLE_IDS.BIRTHDAY);

    return (
      <div key={`${prefix}-${member.id || member.name}`} className={`mgmt-card-wrapper-item ${isBirthday ? 'is-birthday-celebrant' : ''}`}>
        {isBirthday && (
          <div className="mgmt-birthday-badge-pill" title="Today is their Birthday!">
            <span className="bday-pill-ambient-glow" />
            <span className="bday-shimmer-sweep" />
            <div className="bday-icon-gem">
              <Cake size={12} className="bday-cake-svg" />
            </div>
            <span className="bday-tag-title">Birthday Celebrant</span>
            <Sparkles size={11} className="bday-sparkle-svg" />
          </div>
        )}
        <LiveActivityCard
          displayName={member.displayName || member.name}
          username={member.username || member.fallbackUsername || member.name?.toLowerCase()}
          avatar={member.avatarUrl || member.avatar || '/logo.png'}
          bannerImage={banner}
          bannerColor={bannerColor}
          fallbackBanner={null}
          decoration={member.decorationUrl || null}
          status={member.status || 'offline'}
          showStatusIndicator={true}
          verified={true}
          clanTag={null}
          roleBadge={null}
          activity={null}
          rpcActivity={meta}
          href={member.id ? `https://discord.com/users/${member.id}` : 'https://discord.gg/mellowcafe'}
          expandable={false}
        />
      </div>
    );
  }, []);

  return (
    <section id="management" className="mgmt-section-wrapper" aria-label="Management Team">
      {/* Background ambient lighting */}
      <div className="mgmt-ambient-glow glow-1" />
      <div className="mgmt-ambient-glow glow-2" />

      <div className="mgmt-container">
        {/* Section Header */}
        <header className="mgmt-header">
          <h2 className="mgmt-title">Team</h2>

          {/* Filter Pills */}
          <div className="mgmt-filter-tabs">
            <button
              type="button"
              className={`mgmt-filter-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              <span>All Leadership ({displayLeadership.length})</span>
            </button>
            {displayOwnz.length > 0 && (
              <button
                type="button"
                className={`mgmt-filter-btn ${filter === 'ownz' ? 'active' : ''}`}
                onClick={() => setFilter('ownz')}
              >
                <Crown size={14} className="filter-crown-icon" />
                <span>Ownz ({displayOwnz.length})</span>
              </button>
            )}
            {displayManagement.length > 0 && (
              <button
                type="button"
                className={`mgmt-filter-btn ${filter === 'management' ? 'active' : ''}`}
                onClick={() => setFilter('management')}
              >
                <ShieldCheck size={14} className="filter-mgmt-icon" />
                <span>Management ({displayManagement.length})</span>
              </button>
            )}
            {displayStaffs.length > 0 && (
              <button
                type="button"
                className={`mgmt-filter-btn ${filter === 'staffs' ? 'active' : ''}`}
                onClick={() => setFilter('staffs')}
              >
                <Users size={14} className="filter-staff-icon" />
                <span>Staffs ({displayStaffs.length})</span>
              </button>
            )}
            {birthdayMembers.length > 0 && (
              <button
                type="button"
                className={`mgmt-filter-btn bday-tab ${filter === 'birthday' ? 'active' : ''}`}
                onClick={() => setFilter('birthday')}
              >
                <Cake size={14} className="filter-bday-icon" />
                <span>Birthday ({birthdayMembers.length})</span>
              </button>
            )}
          </div>
        </header>

        {/* Content Group Sections */}
        <div className="mgmt-groups-container">
          {/* 1. Birthday Section (Always on top if someone has birthday role) */}
          {(filter === 'all' || filter === 'birthday') && birthdayMembers.length > 0 && (
            <div className="mgmt-group-section bday-group">
              <div className="mgmt-group-header bday-header">
                <div className="mgmt-group-title-wrap">
                  <Cake size={18} className="mgmt-group-icon bday" />
                  <h3 className="mgmt-group-title">Today's Birthday</h3>
                </div>
                <span className="mgmt-group-count bday-count">{birthdayMembers.length}</span>
              </div>
              <div className="mgmt-grid">
                {birthdayMembers.map(m => renderMemberCard(m, 'bday'))}
              </div>
            </div>
          )}

          {/* 2. Ownz Section (Role: 1559987191344791652) */}
          {(filter === 'all' || filter === 'ownz') && displayOwnz.length > 0 && (
            <div className="mgmt-group-section">
              <div className="mgmt-group-header">
                <div className="mgmt-group-title-wrap">
                  <Crown size={18} className="mgmt-group-icon ownz" />
                  <h3 className="mgmt-group-title">Ownz</h3>
                </div>
                <span className="mgmt-group-count">{displayOwnz.length}</span>
              </div>
              <div className="mgmt-grid">
                {sortedOwnz.map(m => renderMemberCard(m, 'ownz'))}
              </div>
            </div>
          )}

          {/* 3. Management Section (Role: 1559987193626370098) */}
          {(filter === 'all' || filter === 'management') && displayManagement.length > 0 && (
            <div className="mgmt-group-section">
              <div className="mgmt-group-header">
                <div className="mgmt-group-title-wrap">
                  <ShieldCheck size={18} className="mgmt-group-icon mgmt" />
                  <h3 className="mgmt-group-title">Management</h3>
                </div>
                <span className="mgmt-group-count">{displayManagement.length}</span>
              </div>
              <div className="mgmt-grid">
                {sortedManagement.map(m => renderMemberCard(m, 'mgmt'))}
              </div>
            </div>
          )}

          {/* 4. Staffs Section (Role: 1559987198579974304) */}
          {(filter === 'all' || filter === 'staffs') && displayStaffs.length > 0 && (
            <div className="mgmt-group-section">
              <div className="mgmt-group-header">
                <div className="mgmt-group-title-wrap">
                  <Users size={18} className="mgmt-group-icon staff" />
                  <h3 className="mgmt-group-title">Staffs</h3>
                </div>
                <span className="mgmt-group-count">{displayStaffs.length}</span>
              </div>
              <div className="mgmt-grid">
                {sortedStaffs.map(m => renderMemberCard(m, 'staff'))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

