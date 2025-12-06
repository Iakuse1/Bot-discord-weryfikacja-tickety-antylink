import {
    Client,
    GatewayIntentBits,
    ActivityType,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    StringSelectMenuBuilder,
    REST,
    Routes,
    PermissionFlagsBits,
    ChannelType
} from 'discord.js';
import 'dotenv/config';

import {
    Duration
} from 'luxon';

const VERIFIED_ROLE_ID = '';
const TICKET_CATEGORY_ID = '';
const SUPPORT_ROLE_ID = '';

const ANTILINK_WHITELIST_ROLE_ID = '';
const ANTILINK_TIMEOUT_MINUTES = 5;
const ANTILINK_LOG_CHANNEL_ID = '';

const URL_REGEX = /(https?:\/\/[^\s]+|discord\.gg\/[^\s]+|www\.[^\s]+)/gi;

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ]
});

const commands = [
    {
        name: 'ticket',
        description: 'Wysyła panel tworzenia ticketów na kanał.',
        default_member_permissions: String(PermissionFlagsBits.Administrator),
    },
    {
        name: 'weryfikacja',
        description: 'Wysyła panel weryfikacyjny na kanał.',
        default_member_permissions: String(PermissionFlagsBits.Administrator),
    },
];

async function registerCommands() {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

    try {
        console.log(`Rozpoczęto odświeżanie ${commands.length} komend aplikacji (/).`);

        await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
            { body: commands },
        );

        console.log(`Pomyślnie załadowano ${commands.length} komend aplikacji (/).`);
    } catch (error) {
        console.error("Błąd podczas rejestracji komend:", error);
    }
}


client.on('ready', async () => {
    console.log(`Bot jest online! Zalogowany jako ${client.user.tag}`);

    client.user.setPresence({
        activities: [{
            name: 'Custom Status',
            type: ActivityType.Custom,
            state: 'Gram na serwerze StormPlay.PL'
        }],
        status: 'online',
    });

    await registerCommands();
});

client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.inGuild() || !message.content) return;

    if (message.member.roles.cache.has(ANTILINK_WHITELIST_ROLE_ID)) {
        return;
    }

    if (URL_REGEX.test(message.content)) {

        const detectedLink = message.content.match(URL_REGEX)?.[0] || 'Link nie wykryty (regex)';
        const fullContent = message.content.substring(0, 1000);

        if (!message.member.moderatable) {
            console.log(`Brak uprawnień do nałożenia kary na ${message.author.tag}`);
            return;
        }

        try {
            await message.delete();

            const timeoutDuration = Duration.fromObject({ minutes: ANTILINK_TIMEOUT_MINUTES });

            await message.member.timeout(timeoutDuration.toMillis(), 'Wysłanie niedozwolonego linku (Anty-Link)');

            const logChannel = message.guild.channels.cache.get(ANTILINK_LOG_CHANNEL_ID);

            if (logChannel) {
                const logEmbed = new EmbedBuilder()
                    .setColor(0xFFA500)
                    .setTitle('🚨 LOG Anty-Link - Zbanowany Link')
                    .setDescription(`**${message.author}** został ukarany przerwą na **${ANTILINK_TIMEOUT_MINUTES} minut** za wysłanie niedozwolonego linku w kanale <#${message.channel.id}>.`)
                    .addFields(
                        { name: 'Użytkownik', value: `${message.author.tag} (${message.author.id})`, inline: true },
                        { name: 'Kara', value: `${ANTILINK_TIMEOUT_MINUTES} min Timeout`, inline: true },
                        { name: 'Wykryty link (początek)', value: `\`${detectedLink}\``, inline: false },
                        { name: 'Pełna Wiadomość', value: `\`\`\`${fullContent}\`\`\``, inline: false },
                    )
                    .setTimestamp()
                    .setFooter({ text: 'Anty-Link System | StormPlay.PL' });

                await logChannel.send({ embeds: [logEmbed] }).catch(err => console.error("Nie udało się wysłać logu do kanału:", err));
            } else {
                console.error("Nie znaleziono kanału logów Anty-Linka!");
            }

            await message.author.send(`Zostałeś ukarany Timeoutem na ${ANTILINK_TIMEOUT_MINUTES} minut na serwerze ${message.guild.name} za wysłanie niedozwolonego linku.`).catch(() => console.log(`Nie udało się wysłać PW do ${message.author.tag}`));

            console.log(`[ANTY-LINK] Użytkownik ${message.author.tag} został ukarany Timeoutem.`);

        } catch (error) {
            console.error('Błąd podczas usuwania wiadomości/nakładania kary:', error);
            const logChannel = message.guild.channels.cache.get(ANTILINK_LOG_CHANNEL_ID);
            if (logChannel) {
                logChannel.send(`:x: **BŁĄD ANTY-LINK:** Nie udało się ukarać ${message.author} lub usunąć wiadomości. Sprawdź uprawnienia bota (Moderowanie Członków).`).catch(() => {});
            }
        }
    }
});


client.on('interactionCreate', async interaction => {
    if (interaction.isCommand() && interaction.commandName === 'weryfikacja') {

        await interaction.reply({ content: 'Wysyłam panel weryfikacyjny...', ephemeral: true });

        const verificationEmbed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle('✅ Weryfikacja')
            .setDescription('Kliknij przycisk poniżej, aby się **zweryfikować** i uzyskać dostęp do serwera!');

        const verificationButton = new ButtonBuilder()
            .setCustomId('verify_button')
            .setLabel('ZWERYFIKUJ')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅');

        const row = new ActionRowBuilder().addComponents(verificationButton);

        await interaction.channel.send({
            embeds: [verificationEmbed],
            components: [row]
        });

        return;
    }

    if (interaction.isButton() && interaction.customId === 'verify_button') {
        const member = interaction.member;

        try {
            await member.roles.add(VERIFIED_ROLE_ID);

            await interaction.reply({
                content: '✅ Pomyślnie zweryfikowano! Witamy na serwerze.',
                ephemeral: true
            });

        } catch (error) {
            console.error(`Błąd dodawania roli ${VERIFIED_ROLE_ID}:`, error);
            await interaction.reply({
                content: '❌ Wystąpił błąd podczas weryfikacji. Sprawdź, czy rola jest poprawna i czy bot ma wyższą rolę od weryfikowanej.',
                ephemeral: true
            });
        }
        return;
    }

    if (interaction.isCommand() && interaction.commandName === 'ticket') {

        await interaction.reply({ content: 'Wysyłam panel ticketów...', ephemeral: true });

        const ticketEmbed = new EmbedBuilder()
            .setColor(0xFFA500)
            .setTitle('🛑 Centrum pomocy:')
            .setDescription(
                'Aby utworzyć ticket, wybierz odpowiednią kategorię poniżej!\n\n' +
                '### Regulamin ticket:\n' +
                '* W przypadku spingowania administracji gracz otrzymuje automatyczną przerwę\n' +
                '* Bez nagrania z wydarzenia nie otrzymasz backupu\n' +
                '* Tworzenie bezsensownych ticketów grozi przerwą lub banem!\n\n' +
                '**Uwaga!** Prosimy o wybranie odpowiedniej kategorii biletu!'
            )
            .setFooter({ text: 'NarkoMc.pl | Tickets' });

        const ticketSelectMenu = new StringSelectMenuBuilder()
            .setCustomId('ticket_select')
            .setPlaceholder('Wybierz typ ticketa...')
            .addOptions([
                {
                    label: 'Zgłoś gracza',
                    description: 'Kliknij tutaj, aby zgłosić gracza',
                    value: 'zglos_gracza',
                    emoji: '📄'
                },
                {
                    label: 'Backup',
                    description: 'Kliknij tutaj, aby otrzymać backup',
                    value: 'backup',
                    emoji: '💾'
                },
                {
                    label: 'Zapomniałem hasła',
                    description: 'Kliknij tutaj, aby otrzymać pomoc z hasłem',
                    value: 'zapomnialem_hasla',
                    emoji: '🔑'
                },
                {
                    label: 'Odwołanie od kary',
                    description: 'Kliknij tutaj, aby odwołać się od bana',
                    value: 'odwolanie_kary',
                    emoji: '⚖️'
                },
                {
                    label: 'Problem z płatnością',
                    description: 'Kliknij tutaj, aby otrzymać pomoc z płatnością',
                    value: 'problem_platnosc',
                    emoji: '💳'
                },
                {
                    label: 'Inna sprawa',
                    description: 'Kliknij tutaj, jeśli masz inną sprawę',
                    value: 'inna_sprawa',
                    emoji: '❓'
                },
            ]);

        const selectRow = new ActionRowBuilder().addComponents(ticketSelectMenu);

        await interaction.channel.send({
            embeds: [ticketEmbed],
            components: [selectRow]
        });
        return;
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_select') {
        const ticketType = interaction.values[0];
        const guild = interaction.guild;
        const user = interaction.user;
        const member = interaction.member;

        const existingTicket = guild.channels.cache.find(c =>
            c.name.startsWith('ticket-') && c.topic === user.id
        );

        if (existingTicket) {
            return interaction.reply({
                content: `Masz już otwarty ticket w kanale: ${existingTicket}.`,
                ephemeral: true
            });
        }

        const channel = await guild.channels.create({
            name: `ticket-${ticketType}-${user.username.substring(0, 10)}`,
            type: 0,
            parent: TICKET_CATEGORY_ID,
            topic: user.id,
            permissionOverwrites: [
                { id: guild.id, deny: [PermissionFlagsBits.ViewChannel], },
                { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory], },
                { id: SUPPORT_ROLE_ID, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory], },
            ],
        });

        const closeButton = new ButtonBuilder()
            .setCustomId('close_ticket_button')
            .setLabel('Zamknij Ticket')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🔒');

        const closeRow = new ActionRowBuilder().addComponents(closeButton);

        await channel.send({
            content: `${member} | <@&${SUPPORT_ROLE_ID}>`,
            embeds: [new EmbedBuilder()
                .setTitle(`Nowy Ticket: ${ticketType.replace('_', ' ').toUpperCase()}`)
                .setDescription(`Witaj ${user}! Opisz swój problem w kilku zdaniach. Administracja wkrótce się z Tobą skontaktuje.`)
                .setColor('Blurple')
                .setFooter({ text: `Ticket ID: ${channel.id}` })
            ],
            components: [closeRow]
        });

        await interaction.reply({
            content: `Twój ticket typu **${ticketType.replace('_', ' ')}** został utworzony: ${channel}`,
            ephemeral: true
        });

        return;
    }

    if (interaction.isButton() && interaction.customId === 'close_ticket_button') {

        const isAuthor = interaction.channel.topic === interaction.user.id;
        const hasSupportRole = interaction.member.roles.cache.has(SUPPORT_ROLE_ID);
        const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);

        if (!isAuthor && !hasSupportRole && !isAdmin) {
            return interaction.reply({
                content: 'Tylko autor ticketa lub pracownik wsparcia może go zamknąć.',
                ephemeral: true
            });
        }

        await interaction.reply({
            content: `🔒 **Ticket zamyka:** ${interaction.user.tag}. Kanał zostanie usunięty za 5 sekund.`,
        });

        setTimeout(() => {
            interaction.channel.delete().catch(console.error);
        }, 5000);

        return;
    }

});

client.login(process.env.DISCORD_TOKEN);