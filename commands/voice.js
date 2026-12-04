/* jshint esversion: 11 */

const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { formatDuration } = require('../voice-sessions');

const MAX_LISTED = 5;

module.exports = {
	data: new SlashCommandBuilder()
		.setName('voice')
		.setDescription('Voice channel information')
		.addSubcommand(command => command.setName('longest').setDescription('Show the voice channels with the longest running sessions')),
	help: true,
	checkPerm(perm, commandName, parentName) {
		return perm >= global.PERM_MEMBER;
	},
	async execute(interaction, guild, member, perm) {
		const ignored = new Set([guild.afkChannelId, ...(global.config.voiceSessionIgnoredChannels || [])]);
		const now = Date.now();

		const lines = global.voiceSessions.longest()
			.map(({ channelId, startedAt }) => ({ channel: guild.channels.cache.get(channelId), startedAt }))
			.filter(({ channel }) => channel && channel.isVoiceBased() && !ignored.has(channel.id))
			.filter(({ channel }) => channel.permissionsFor(member)?.has(PermissionFlagsBits.ViewChannel))
			.map(({ channel, startedAt }) => ({ channel, startedAt, humans: channel.members.filter(m => !m.user.bot).size }))
			.filter(({ humans }) => humans > 0)
			.slice(0, MAX_LISTED)
			.map(({ channel, startedAt, humans }, index) => {
				const people = `${humans} ${humans === 1 ? 'member' : 'members'}`;
				return `${index + 1}. ${channel} - **${formatDuration(now - startedAt)}** (${people}, since <t:${Math.floor(startedAt / 1000)}:t>)`;
			});

		const embed = {
			title: 'Longest Voice Sessions',
			description: lines.length ? lines.join('\n') : 'No one is in a voice channel right now.',
			footer: { text: 'A session runs from the first person joining an empty channel until it empties.' },
		};

		return global.ephemeralReply(interaction, { embeds: [embed] });
	},
};
