import SwiftUI
#if SWIFT_PACKAGE
import AudienceCore
#endif

/// The wand next to a field, or "Aide IA" above a question: opens the help that writes or improves it.
struct QuestionAIButton: View {
    let field: QuestionAIField
    let number: Int
    @Binding var question: Question
    @Binding var title: String
    /// The statements of the other questions, read only when the sheet opens,
    /// so that typing in the editor does not recompute them.
    let others: () -> [String]
    @State private var snapshot: [String]?

    var body: some View {
        Group {
            if field == .question {
                Button("Aide IA", systemImage: "wand.and.sparkles", action: open)
                    .help("Générer ou améliorer la question avec un assistant IA")
            } else {
                Button("Aide IA : \(field.label)", systemImage: "wand.and.sparkles", action: open)
                    .labelStyle(.iconOnly).foregroundStyle(.secondary)
                    .help("Aide IA : rédiger ou améliorer ce texte")
            }
        }
        .buttonStyle(.borderless)
        #if DEBUG
        // AUDIENCE_SNAPSHOT_AI=<field label>: opens that help; on the Mac, with AUDIENCE_SNAPSHOT_DIR, also saves a PNG of it.
        .task {
            guard ProcessInfo.processInfo.environment["AUDIENCE_SNAPSHOT_AI"] == field.label else { return }
            try? await Task.sleep(for: .seconds(3))
            open()
            #if os(macOS)
            guard let dir = ProcessInfo.processInfo.environment["AUDIENCE_SNAPSHOT_DIR"] else { return }
            try? await Task.sleep(for: .seconds(2))
            DebugSnapshots.snap("ai-\(field.label)", to: URL(filePath: dir))
            #endif
        }
        #endif
        .sheet(isPresented: Binding(get: { snapshot != nil }, set: { if !$0 { snapshot = nil } })) {
            if let snapshot {
                QuestionAISheet(field: field, number: number, question: $question, title: $title, others: snapshot)
            }
        }
    }

    private func open() { snapshot = others() }
}

/// Writes a question or one of its fields with the connected assistant, then lets the user check
/// the proposal before it replaces the text. Nothing is sent before a button is pressed.
struct QuestionAISheet: View {
    let field: QuestionAIField
    let number: Int
    @Binding var question: Question
    @Binding var title: String
    let others: [String]

    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var chatGPT = ChatGPTAuth.shared
    private let keys = AIKeyStore.shared
    @AppStorage("ai.provider") private var providerID = QuizProvider.chatGPT.rawValue
    @AppStorage(AICustomInstructions.key) private var profile = ""
    @State private var instruction = ""
    @State private var managing = false
    @State private var task: Task<Void, Never>?
    @State private var requestID: UUID?
    @State private var error: String?
    /// The text of a field proposal, editable before it is used.
    @State private var proposal = ""
    @State private var proposedQuestion: Question?
    /// What the proposal was written from: if the field changes meanwhile, the proposal is not used.
    @State private var baseline: String?
    @State private var baselineQuestion: Question?
    @FocusState private var instructionFocused: Bool
    #if os(macOS)
    private let tapLower = "cliquez sur"
    #else
    private let tapLower = "touchez"
    #endif

    private var busy: Bool { requestID != nil }
    private func isConnected(_ service: QuizProvider) -> Bool {
        service.usesAccount ? chatGPT.activeAccount?.canUsePlan == true : keys.connected.contains(service)
    }
    private var connectedProviders: [QuizProvider] { QuizProvider.allCases.filter(isConnected) }
    /// The preferred assistant when it is connected, otherwise the first one that is.
    private var provider: QuizProvider? {
        if let saved = QuizProvider(rawValue: providerID), isConnected(saved) { return saved }
        return connectedProviders.first
    }

    private func request(_ action: QuestionAIAction) -> QuestionAIRequest {
        QuestionAIRequest(field: field, action: action, instruction: instruction, quizTitle: title, question: question,
                          number: number, otherStatements: others, profile: profile)
    }
    private var original: String { request(.rephrase).original }
    private var hasProposal: Bool { proposedQuestion != nil || !proposal.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var stale: Bool {
        field == .question ? baselineQuestion.map { $0 != question } ?? false : baseline.map { $0 != original } ?? false
    }
    private var canApply: Bool { !busy && hasProposal && !stale }
    private var subtitle: String {
        switch field {
        case .question: "Question \(number) · \(question.kind.title)"
        case .title: field.label
        default: "Question \(number) · \(field.label)"
        }
    }

    var body: some View {
        layout
            .sheet(isPresented: $managing) { AIAssistantsSheet(isPresented: $managing) }
            .task(id: provider?.rawValue) { if let provider { await keys.refreshModels(provider) } }
            .onAppear { instructionFocused = provider != nil }
            .onDisappear(perform: cancel)
    }

    @ViewBuilder private var layout: some View {
        #if os(macOS)
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Aide IA").font(.title2.bold())
                    Text(subtitle).foregroundStyle(.secondary)
                }
                Spacer()
            }
            .padding([.horizontal, .top], 20)
            form
            Divider()
            HStack {
                Spacer()
                Button("Annuler") { dismiss() }.keyboardShortcut(.cancelAction)
                Button(original.isEmpty ? "Insérer" : "Remplacer", action: apply)
                    .buttonStyle(.borderedProminent).disabled(!canApply)
            }
            .padding(16)
        }
        .frame(width: 580, height: 620)
        #else
        NavigationStack {
            form
                .navigationTitle("Aide IA")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { CloseButton { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button(original.isEmpty ? "Insérer" : "Remplacer", action: apply)
                            .buttonStyle(.glassProminent).disabled(!canApply)
                    }
                }
        }
        .presentationSizing(.form)
        #endif
    }

    private var form: some View {
        Form {
            #if os(iOS)
            Section { Text(subtitle).foregroundStyle(.secondary) }
            #endif
            if let provider {
                Section {
                    HStack(spacing: 12) {
                        Picker("Assistant", selection: Binding(get: { provider.rawValue }, set: { providerID = $0 })) {
                            ForEach(connectedProviders) { Text($0.name).tag($0.rawValue) }
                        }
                        .disabled(busy)
                        Button("Gérer…") { managing = true }.disabled(busy)
                    }
                }
                requestSection(provider)
                if hasProposal { proposalSection }
            } else {
                Section {
                    Text("Connectez ChatGPT avec votre compte, ou Claude, Gemini ou Groq avec une clé API, pour rédiger avec un assistant.")
                        .foregroundStyle(.secondary)
                    Button("Connecter un assistant…", systemImage: "link") { managing = true }
                }
            }
        }
        .formStyle(.grouped)
    }

    private func requestSection(_ provider: QuizProvider) -> some View {
        Section {
            TextField("Votre demande", text: $instruction, prompt: Text(field.placeholder), axis: .vertical)
                .lineLimit(2...5).labelsHidden().focused($instructionFocused)
                .disabled(busy)
                .onKeyPress(.return, phases: .down) { press in
                    guard press.modifiers.isEmpty else { return .ignored }
                    if !busy, request(.write).canGenerate { run(.write, with: provider) }
                    return .handled
                }
            // One row: the four short titles fit the sheet on the Mac and the iPad, at any text size
            // up to the accessibility sizes, where they scroll.
            ScrollView(.horizontal) {
                HStack(spacing: 12) { actions(provider) }.padding(.vertical, 2)
            }
            .scrollIndicators(.hidden).scrollBounceBehavior(.basedOnSize)
            if busy {
                HStack(spacing: 10) {
                    ProgressView().controlSize(.small)
                    Text("\(provider.name) prépare une proposition…").foregroundStyle(.secondary)
                    Spacer()
                    Button("Arrêter", action: cancel).buttonStyle(.borderless)
                }
            }
            if let error { AIErrorLabel(text: error) }
        } header: {
            Text("Votre demande")
        } footer: {
            Text("Quand vous \(tapLower) un bouton, le titre du questionnaire, les énoncés des questions et le texte de cette question sont envoyés à \(provider.company). Les images, les vidéos et les réponses des participants ne le sont jamais.")
        }
    }

    @ViewBuilder private func actions(_ provider: QuizProvider) -> some View {
        let canWrite = !busy && request(.write).canGenerate
        #if os(iOS)
        // In an iPad Form row, the prominent button style loses its title or its icon and grows
        // to the row's height: the capsule is drawn by hand, as the editor's first-question button.
        Button { run(.write, with: provider) } label: {
            HStack(spacing: 6) {
                Image(systemName: "wand.and.sparkles")
                Text(QuestionAIAction.write.label).lineLimit(1)
            }
            .font(.body.weight(.semibold)).foregroundStyle(.white)
                .padding(.horizontal, 16).padding(.vertical, 8)
                .background(Color.accentColor, in: .capsule)
                .opacity(canWrite ? 1 : 0.4)
        }
        .buttonStyle(.plain).fixedSize()
        .disabled(!canWrite)
        #else
        Button(QuestionAIAction.write.label, systemImage: "wand.and.sparkles") { run(.write, with: provider) }
            .buttonStyle(.borderedProminent).fixedSize()
            .disabled(!canWrite)
        #endif
        if !original.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            ForEach([QuestionAIAction.rephrase, .shorten, .clarify]) { action in
                Button(action.label) { run(action, with: provider) }
                    .buttonStyle(.bordered).fixedSize().disabled(busy)
            }
        }
    }

    private var proposalSection: some View {
        Section {
            if let proposedQuestion {
                QuestionAIPreview(question: proposedQuestion)
            } else {
                TextField("Texte proposé", text: $proposal, axis: .vertical)
                    .lineLimit(field.isSingleLine ? 1...3 : 3...12).labelsHidden()
            }
            if stale {
                Label("Le texte a changé depuis la demande. Générez une nouvelle proposition.", systemImage: "exclamationmark.triangle")
                    .font(.callout).foregroundStyle(.orange)
            }
        } header: {
            Text("Proposition")
        } footer: {
            Text(proposedQuestion == nil ? "Vous pouvez modifier le texte avant de l’utiliser." : "Relisez la proposition : vous pourrez encore la modifier dans l’éditeur.")
        }
    }

    // MARK: Generation

    private func run(_ action: QuestionAIAction, with service: QuizProvider) {
        let request = request(action)
        guard !busy, request.canGenerate else { return }
        cancel()
        error = nil; proposal = ""; proposedQuestion = nil
        let id = UUID()
        requestID = id
        if field == .question { baselineQuestion = question } else { baseline = original }
        task = Task { @MainActor in
            defer { if requestID == id { requestID = nil; task = nil } }
            do {
                let key = service.usesAccount ? "" : try keys.key(for: service)
                let model = service.usesAccount ? "" : (keys.model(for: service) ?? "")
                guard service.usesAccount || !model.isEmpty else { throw AudienceError.message("Aucun modèle n’est choisi pour \(service.name).") }
                let reply = try await service.complete(model: model, key: key, system: request.system, prompt: try request.prompt())
                try Task.checkCancellation()
                guard requestID == id else { return }
                if field == .question { proposedQuestion = try request.proposal(from: reply) }
                else { proposal = try request.text(from: reply) }
            } catch is CancellationError {} catch {
                guard requestID == id, !Task.isCancelled else { return }
                if service == .chatGPT { chatGPT.handleAPIError(error) }
                self.error = error.localizedDescription
                baseline = nil; baselineQuestion = nil
            }
        }
    }

    private func cancel() {
        task?.cancel(); task = nil; requestID = nil
    }

    private func apply() {
        guard canApply else { return }
        if let proposedQuestion {
            question = proposedQuestion
        } else {
            let text = proposal.trimmingCharacters(in: .whitespacesAndNewlines)
            switch field {
            case .question: break
            case .title: title = text
            case .statement: question["question"] = .string(RichText.html(fromMarkdown: text))
            case .clozeText: question["clozeText"] = .string(text)
            case .answer(let i):
                var answers = question.answers
                guard answers.indices.contains(i) else { return }
                answers[i] = text.htmlEscaped; question.answers = answers
            case .label(let i):
                var labels = question["legendLabels"].array
                guard labels.indices.contains(i) else { return }
                var label = labels[i].object; label["text"] = .string(text); labels[i] = .object(label)
                question["legendLabels"] = .array(labels)
            }
        }
        dismiss()
    }
}

/// The proposed question as the editor would show it: statement, then answers, text with gaps or labels.
struct QuestionAIPreview: View {
    let question: Question

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(RichText.attributed(question["question"].string)).font(.headline)
            switch question.kind {
            case .multiple, .checkbox:
                let poll = question.kind == .multiple && question["isPollMode"].bool
                ForEach(question.answers.indices, id: \.self) { i in
                    let correct = !poll && (question.kind == .multiple ? question["correctIndex"].int == i
                                            : question["correctIndexes"].array.map(\.int).contains(i))
                    Label {
                        Text(RichText.attributedAnswer(question.answers[i]))
                    } icon: {
                        Image(systemName: correct ? "checkmark.circle.fill" : "circle")
                            .foregroundStyle(correct ? Color.green : Color.secondary)
                    }
                    .accessibilityValue(correct ? "Bonne réponse" : "")
                }
            case .ranking:
                ForEach(question.answers.indices, id: \.self) { i in
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(i + 1)").monospacedDigit().foregroundStyle(.secondary)
                        Text(RichText.attributedAnswer(question.answers[i]))
                    }
                }
            case .cloze:
                Text(question["clozeText"].string).textSelection(.enabled)
            case .labelimage:
                ForEach(Array(question["legendLabels"].array.enumerated()), id: \.offset) { i, label in
                    Text("Étiquette \(i + 1) : \(label["text"].string)")
                }
            default:
                EmptyView()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 4)
    }
}

/// Connecting and choosing the assistants, from a sheet that needs one.
struct AIAssistantsSheet: View {
    @Binding var isPresented: Bool

    var body: some View {
        #if os(macOS)
        VStack(spacing: 0) {
            HStack {
                Text("Assistants IA").font(.title2.bold())
                Spacer()
                Button("Terminé") { isPresented = false }.keyboardShortcut(.cancelAction)
            }.padding(20)
            AIAssistantsMacView()
        }.frame(width: 640, height: 640)
        #else
        NavigationStack {
            Form { AIAssistantsSection() }
                .navigationTitle("Assistants IA")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { DoneButton { isPresented = false } } }
        }
        .presentationSizing(.form)
        #endif
    }
}
