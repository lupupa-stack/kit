const isType = (node) => {
  const declaration = node.type === 'ExportNamedDeclaration' ? node.declaration : node;

  return declaration?.type === 'TSTypeAliasDeclaration' || declaration?.type === 'TSInterfaceDeclaration';
};

export default {
  rules: {
    'types-last': {
      meta: {
        type: 'layout',
        docs: { description: 'Keep top-level type and interface declarations at the bottom of the file.' },
        fixable: 'code',
        schema: [],
        messages: { order: 'Move type and interface declarations to the bottom of the file.' },
      },
      create(context) {
        return {
          Program(program) {
            const statements = program.body;
            const firstType = statements.findIndex(isType);

            if (firstType < 0 || statements.slice(firstType).every(isType)) return;
            const source = context.sourceCode;
            const chunks = statements.map((node, index) => {
              const comments = source.getCommentsBefore(node);
              const start = comments.length ? comments[0].range[0] : node.range[0];
              const previousEnd = index ? statements[index - 1].range[1] : 0;

              // Keep comments attached to the following declaration, including its documentation.
              return { node, start: Math.max(previousEnd, start), end: node.range[1] };
            });

            context.report({
              node: statements[firstType],
              messageId: 'order',
              fix(fixer) {
                const ordered = [
                  ...chunks.filter(chunk => !isType(chunk.node)),
                  ...chunks.filter(chunk => isType(chunk.node)),
                ];
                const prefix = source.text.slice(0, chunks[0].start);
                const suffix = source.text.slice(chunks.at(-1).end);

                const declarations = ordered.map(chunk => source.text.slice(chunk.start, chunk.end)).join('\n\n');

                return fixer.replaceTextRange([0, source.text.length], prefix + declarations + suffix);
              },
            });
          },
        };
      },
    },
  },
};
